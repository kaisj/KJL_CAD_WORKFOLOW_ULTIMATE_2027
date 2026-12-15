import 'dotenv/config';
import { execFile, spawn } from 'child_process';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { nlpRepository } from './src/nlp/nlpRepository';
import type { NlpContextPayload, NlpInterpretProposal } from './src/nlp/types';
import { WORKFLOW_NODE_DESCRIPTORS } from './src/workflow/nodeRegistry';

const PORT = Number(process.env.PORT || 3000);

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey === 'PLACEHOLDER_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_NODE_TYPES = WORKFLOW_NODE_DESCRIPTORS.map((d) => d.type);
const CATALOG_HINTS = WORKFLOW_NODE_DESCRIPTORS.map(
  (d) => `- ${d.type} (${d.label}): ${d.aiConfigHint}`
).join('\n');

async function enrichProposalWithGemini(
  ai: GoogleGenAI,
  proposal: NlpInterpretProposal,
  insertSafetyPause: boolean
): Promise<{
  workflowName: string;
  summary: string;
  warnings: string[];
  steps: NlpInterpretProposal['steps'];
}> {
  const state = nlpRepository.getState();
  const synonymContext = state.NLPSynonyms.map(
    (s) => `- ${s.canonical}: ${s.variants.join(', ')}`
  ).join('\n');

  const systemInstruction = `Tu es un architecte d'automatisation AutoCAD expert pour "KJL Workflows Studio" (inspiré de Dynamo pour AutoCAD).
Traduis l'intention utilisateur (français ou anglais, jargon CAO/AutoCAD) en un pipeline nodal structuré utilisant EXCLUSIVEMENT les types de nœuds du catalogue ci-dessous.

Module cible détecté : ${proposal.targetModule}
Intention détectée : ${proposal.intentName} (confiance ${Math.round(proposal.confidence * 100)}%)
Entités extraites : ${JSON.stringify(proposal.extractedEntities)}

Synonymes métier connus :
${synonymContext}

Catalogue KJL Workflows Studio :
${CATALOG_HINTS}

Règles strictes :
- Chaque étape doit référencer un nodeType valide du catalogue.
- connectFromStepIndex indique l'index 0-based de l'étape précédente (ou -1 pour un nœud source initial).
- sourcePort vaut "out" par défaut, ou "true" / "false" après logic_condition ou qa_audit_standards.
- configJson est une chaîne JSON valide contenant uniquement les paramètres utiles du nœud.
${insertSafetyPause ? '- Insère obligatoirement un nœud "logic_pause" juste avant toute action destructive (purge, remplacement blocs, nettoyage DWG, effacement).' : ''}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: proposal.rawUtterance,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          workflowName: { type: Type.STRING, description: 'Nom court du workflow en français.' },
          summary: { type: Type.STRING, description: 'Résumé de la chaîne automatisée.' },
          warnings: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                nodeType: { type: Type.STRING },
                label: { type: Type.STRING },
                sourcePort: { type: Type.STRING },
                connectFromStepIndex: { type: Type.INTEGER },
                configJson: { type: Type.STRING, description: 'JSON stringified config object' },
              },
              required: ['nodeType', 'label', 'sourcePort', 'connectFromStepIndex', 'configJson'],
            },
          },
        },
        required: ['workflowName', 'summary', 'steps'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Le modèle Gemini a renvoyé une réponse vide.');
  }

  const parsed = JSON.parse(rawText);
  const validSteps = (Array.isArray(parsed.steps) ? parsed.steps : [])
    .filter((s: any) => VALID_NODE_TYPES.includes(s.nodeType))
    .map((s: any, idx: number) => {
      let config: Record<string, any> = {};
      try {
        config = s.configJson ? JSON.parse(s.configJson) : {};
      } catch {
        config = {};
      }
      return {
        nodeType: s.nodeType,
        label: String(s.label || s.nodeType),
        sourcePort: (s.sourcePort === 'true' || s.sourcePort === 'false' ? s.sourcePort : 'out') as
          | 'out'
          | 'true'
          | 'false',
        connectFromStepIndex:
          typeof s.connectFromStepIndex === 'number' &&
          s.connectFromStepIndex >= 0 &&
          s.connectFromStepIndex < idx
            ? s.connectFromStepIndex
            : idx > 0
            ? idx - 1
            : undefined,
        config,
      };
    });

  if (validSteps.length === 0) {
    throw new Error('Aucune brique valide du catalogue KJL n’a pu être extraite.');
  }

  return {
    workflowName: parsed.workflowName || 'Workflow généré',
    summary: parsed.summary || 'Pipeline généré par assistant NLP.',
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings : [],
    steps: validSteps,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // =========================================================================
  // 1. INTEGRATED KJL NLP STUDIO UNIFIED API & WORKFLOW GENERATION
  // =========================================================================
  app.get('/api/nlp/state', (_req: Request, res: Response) => {
    return res.json(nlpRepository.getState());
  });

  app.post('/api/nlp/interpret', async (req: Request, res: Response) => {
    const utterance = String(req.body?.utterance || req.body?.prompt || '').trim();
    const insertSafetyPause = req.body?.insertSafetyPause !== false;
    const mode = String(req.body?.mode || 'auto') as 'auto' | 'deterministic' | 'gemini';
    const context = (req.body?.context || undefined) as NlpContextPayload | undefined;

    if (!utterance) {
      return res.status(400).json({ error: 'Veuillez saisir une instruction ou commande métier.' });
    }
    if (utterance.length > 2000) {
      return res.status(400).json({ error: 'La requête dépasse la limite autorisée (2000 caractères).' });
    }

    const baseProposal = nlpRepository.interpretDeterministic(utterance, {
      context,
      insertSafetyPause,
    });
    const store = nlpRepository.getState();
    const ai = createGeminiClient();

    const shouldUseGemini =
      mode === 'gemini' || (mode === 'auto' && store.settings.preferGeminiWhenAvailable && Boolean(ai));

    if (mode === 'gemini' && !ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error:
          'Clé Gemini serveur non configurée. Utilisez le mode Parseur Local Déterministe intégré ou configurez GEMINI_API_KEY.',
      });
    }

    if (shouldUseGemini && ai) {
      try {
        const enriched = await enrichProposalWithGemini(ai, baseProposal, insertSafetyPause);
        return res.json({
          ...baseProposal,
          steps: enriched.steps,
          summary: enriched.summary,
          warnings: Array.from(new Set([...baseProposal.warnings, ...enriched.warnings])),
          engine: 'gemini',
          workflowName: enriched.workflowName,
        });
      } catch (err: any) {
        if (mode === 'gemini') {
          const status = Number(err?.status || 500);
          return res.status(status >= 400 && status < 600 ? status : 500).json({
            error: err?.message || 'Erreur lors de la génération NLP Gemini.',
          });
        }
        return res.json({
          ...baseProposal,
          warnings: [
            ...baseProposal.warnings,
            `Mode déterministe utilisé (Gemini indisponible : ${err?.message || 'erreur'})`,
          ],
        });
      }
    }

    return res.json(baseProposal);
  });

  app.post('/api/nlp/intents', (req: Request, res: Response) => {
    const body = req.body || {};
    if (!String(body.name || '').trim() || !body.targetModule) {
      return res.status(400).json({ error: 'Nom et module cible requis.' });
    }
    return res.json(nlpRepository.upsertIntent(body));
  });

  app.delete('/api/nlp/intents/:id', (req: Request, res: Response) => {
    return res.json(nlpRepository.deleteIntent(req.params.id));
  });

  app.post('/api/nlp/entities', (req: Request, res: Response) => {
    const body = req.body || {};
    if (!String(body.name || '').trim() || !String(body.pattern || '').trim()) {
      return res.status(400).json({ error: 'Nom et motif regex requis.' });
    }
    return res.json(nlpRepository.upsertEntity(body));
  });

  app.delete('/api/nlp/entities/:id', (req: Request, res: Response) => {
    return res.json(nlpRepository.deleteEntity(req.params.id));
  });

  app.post('/api/nlp/synonyms', (req: Request, res: Response) => {
    const body = req.body || {};
    if (!String(body.canonical || '').trim()) {
      return res.status(400).json({ error: 'Terme canonique requis.' });
    }
    return res.json(nlpRepository.upsertSynonym(body));
  });

  app.delete('/api/nlp/synonyms/:id', (req: Request, res: Response) => {
    return res.json(nlpRepository.deleteSynonym(req.params.id));
  });

  app.post('/api/nlp/vocabulary', (req: Request, res: Response) => {
    const body = req.body || {};
    if (!String(body.term || '').trim()) {
      return res.status(400).json({ error: 'Terme de vocabulaire requis.' });
    }
    return res.json(nlpRepository.upsertVocabulary(body));
  });

  app.delete('/api/nlp/vocabulary/:id', (req: Request, res: Response) => {
    return res.json(nlpRepository.deleteVocabulary(req.params.id));
  });

  app.post('/api/nlp/feedback', (req: Request, res: Response) => {
    const body = req.body || {};
    if (!String(body.utterance || '').trim() || !body.predictedIntentId || !body.rating) {
      return res.status(400).json({ error: 'Données de feedback incomplètes.' });
    }
    return res.json(
      nlpRepository.recordFeedback({
        utterance: String(body.utterance).trim(),
        predictedIntentId: String(body.predictedIntentId),
        predictedModule: body.predictedModule || 'workflow_studio',
        rating: body.rating === 'negative' ? 'negative' : 'positive',
        correctedIntentId: body.correctedIntentId ? String(body.correctedIntentId) : undefined,
        correctionNote: body.correctionNote ? String(body.correctionNote) : undefined,
      })
    );
  });

  app.post('/api/nlp/feedback/:id/promote', (req: Request, res: Response) => {
    return res.json(nlpRepository.promoteFeedback(req.params.id));
  });

  app.post('/api/nlp/feedback/:id/dismiss', (req: Request, res: Response) => {
    return res.json(nlpRepository.dismissFeedback(req.params.id));
  });

  app.post('/api/nlp/evaluate', (_req: Request, res: Response) => {
    return res.json(nlpRepository.runEvaluation());
  });

  app.post('/api/nlp/models/publish', (req: Request, res: Response) => {
    const version = String(req.body?.version || '').trim();
    const notes = String(req.body?.notes || '').trim();
    const result = nlpRepository.publishModelVersion(version, notes);
    if (result.error) {
      return res.status(422).json({ error: result.error, state: result.state });
    }
    return res.json(result.state);
  });

  app.post('/api/nlp/models/:id/rollback', (req: Request, res: Response) => {
    return res.json(nlpRepository.rollbackModelVersion(req.params.id));
  });

  app.put('/api/nlp/settings', (req: Request, res: Response) => {
    const current = nlpRepository.getState().settings;
    const next = {
      captureExecutionFeedback:
        req.body?.captureExecutionFeedback ?? current.captureExecutionFeedback,
      requireEvaluationBeforePromotion:
        req.body?.requireEvaluationBeforePromotion ?? current.requireEvaluationBeforePromotion,
      allowSynonymExpansion: req.body?.allowSynonymExpansion ?? current.allowSynonymExpansion,
      minConfidenceThreshold:
        typeof req.body?.minConfidenceThreshold === 'number'
          ? Math.max(0.1, Math.min(0.95, req.body.minConfidenceThreshold))
          : current.minConfidenceThreshold,
      preferGeminiWhenAvailable:
        req.body?.preferGeminiWhenAvailable ?? current.preferGeminiWhenAvailable,
    };
    return res.json(nlpRepository.updateSettings(next));
  });

  // Backward-compatible WorkflowPromptBar route reusing shared NLP repository + Gemini enrichment
  app.post('/api/workflows/nlp-generate', async (req: Request, res: Response) => {
    const prompt = String(req.body?.prompt || '').trim();
    const insertSafetyPause = Boolean(req.body?.insertSafetyPause);

    if (!prompt) {
      return res.status(400).json({ error: 'Veuillez saisir une description ou commande AutoCAD.' });
    }
    if (prompt.length > 2000) {
      return res.status(400).json({ error: 'Le prompt dépasse la limite autorisée (2000 caractères).' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error:
          'Clé Gemini serveur non configurée. Utilisez le mode Parseur Local Déterministe intégré ou configurez GEMINI_API_KEY.',
      });
    }

    try {
      const baseProposal = nlpRepository.interpretDeterministic(prompt, {
        context: { activeTab: 'workflows' },
        insertSafetyPause,
      });
      const enriched = await enrichProposalWithGemini(ai, baseProposal, insertSafetyPause);
      return res.json({
        ...enriched,
        proposal: {
          ...baseProposal,
          steps: enriched.steps,
          summary: enriched.summary,
          engine: 'gemini',
        },
        engine: 'gemini',
      });
    } catch (err: any) {
      const status = Number(err?.status || 500);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        error: err?.message || 'Erreur lors de la génération NLP Gemini.',
      });
    }
  });

  // =========================================================================
  // 2. SCRIPT BRICK HELPER (Generate AutoLISP / Python / C# inside Inspector)
  // =========================================================================
  app.post('/api/workflows/generate-script', async (req: Request, res: Response) => {
    const language = String(req.body?.language || 'python');
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) {
      return res.status(400).json({ error: 'Décrivez le comportement souhaité pour le script.' });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error: 'Clé Gemini non configurée sur le serveur.',
      });
    }

    const langGuide =
      language === 'autolisp'
        ? 'Écris une routine AutoLISP propre (defun c:kjl_custom ...). Tu peux utiliser {{layer}}, {{count}}, {{handles}} si utile.'
        : language === 'csharp'
        ? 'Écris un handler C# AutoCAD .NET (Transaction + BlockTableRecord) concis pour KJLCadBridge.'
        : 'Écris un script Python style Dynamo (entrées disponibles : IN_ENTITIES, IN_HANDLES, IN_COUNT ; assigne le résultat à OUT).';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${langGuide}\n\nBesoin utilisateur : ${prompt}`,
        config: {
          systemInstruction:
            'Retourne uniquement le code source prêt à exécuter, sans balises Markdown ``` ni commentaires superflus hors code.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      const code = (response.text ?? '').replace(/^```[a-z]*\n?/i, '').replace(/```$/i, '').trim();
      return res.json({ code });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Erreur génération de code.' });
    }
  });

  // =========================================================================
  // 3. AUTOCAD / CIVIL 3D BRIDGE PROBE, PORT SCAN & FAULT TELEMETRY
  // =========================================================================
  interface ServerBridgeLog {
    id: string;
    timestamp: string;
    level: 'INFO' | 'WARN' | 'ERROR';
    source: string;
    message: string;
    detail?: string;
    errorCode?: string;
    framework?: string;
  }

  const bridgeTerminalBuffer: ServerBridgeLog[] = [];
  const pushBridgeTerminalLog = (
    level: 'INFO' | 'WARN' | 'ERROR',
    source: string,
    message: string,
    detail?: string,
    errorCode?: string,
    framework?: string
  ) => {
    const entry: ServerBridgeLog = {
      id: `blog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString('fr-FR', { hour12: false }),
      level,
      source,
      message,
      detail,
      errorCode,
      framework,
    };
    bridgeTerminalBuffer.unshift(entry);
    if (bridgeTerminalBuffer.length > 200) bridgeTerminalBuffer.pop();

    const formatted = `[${entry.timestamp}][KJL-BRIDGE][${level}][${source}] ${message}${
      errorCode ? ` (${errorCode})` : ''
    }`;
    if (level === 'ERROR') {
      console.error(formatted);
      if (detail) console.error(detail);
    } else if (level === 'WARN') {
      console.warn(formatted);
    } else {
      console.log(formatted);
    }
  };


  // =========================================================================
  // KJL Pro Bridge (.NET plugin) — auth token file & instance discovery
  // =========================================================================
  const BRIDGE_TOKEN_DIR = path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
    'KJLProTools'
  );
  const BRIDGE_PORT_MIN = 5055;
  const BRIDGE_PORT_MAX = 5070;

  function readBridgeToken(port: number | null | undefined): string | null {
    if (port == null) return null;
    try {
      const tokenFile = path.join(BRIDGE_TOKEN_DIR, `bridge_token_${port}.txt`);
      if (fs.existsSync(tokenFile)) {
        const token = fs.readFileSync(tokenFile, 'utf-8').trim();
        if (token) return token;
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  function portFromUrl(url: string): number | null {
    try {
      const u = new URL(url);
      if (u.port) return Number(u.port);
      return u.protocol === 'https:' ? 443 : 80;
    } catch {
      return null;
    }
  }

  function bridgeHeaders(hostUrl: string, manualToken?: string): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = (manualToken || '').trim() || readBridgeToken(portFromUrl(hostUrl));
    if (token) headers['X-KJL-Token'] = token;
    return headers;
  }

  // Scan all plugin ports and return the first live bridge base URL (zero-config discovery)
  async function findLiveBridgeHost(manualToken?: string): Promise<string | null> {
    for (let port = BRIDGE_PORT_MIN; port <= BRIDGE_PORT_MAX; port++) {
      const base = `http://127.0.0.1:${port}`;
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 700);
        const resp = await fetch(`${base}/cad/health`, {
          headers: bridgeHeaders(base, manualToken),
          signal: controller.signal,
        });
        clearTimeout(t);
        if (resp.ok) {
          const data = await resp.json().catch(() => ({}));
          if (data.connected !== false) return base;
        }
      } catch {
        /* next port */
      }
    }
    return null;
  }

  // Workflow node type -> plugin /cad/* route (KJLProToolsBridge .NET)
  const NODE_TO_CAD_ROUTE: Record<string, string> = {
    source_query_entities: '/cad/check_objects',
    source_select_cad: '/cad/select_by_criteria',
    source_scan_blocks: '/cad/scan_blocks',
    source_fetch_layers: '/cad/fetch_layers',
    source_manual_handles: '/cad/check_objects',
    geom_polyline_points: '/cad/get_polylines',
    action_distribute_polyline: '/cad/distribute_blocks_polyline',
    action_transform_handles: '/cad/transform_handles',
    action_batch_modify: '/cad/batch_process_objects',
    action_create_layer: '/cad/apply_layers',
    action_colorize_blocks: '/cad/colorize_selected_blocks',
    action_highlight_blocks: '/cad/highlight_blocks',
    action_clear_highlights: '/cad/clear_block_highlights',
    action_replace_blocks: '/cad/replace_blocks',
    action_purge_blocks: '/cad/purge_unused_blocks',
    action_drawing_cleanup: '/cad/run_drawing_cleanup',
    qa_audit_standards: '/cad/run_version_audit',
    action_sync_takeoff_mleaders: '/cad/sync_takeoff_mleaders',
    action_edit_attributes: '/cad/batch_edit_attributes',
    action_cad_command: '/cad/execute_cad_command',
    action_cad_script: '/cad/execute_cad_command',
    output_zoom_entities: '/cad/zoom_entity',
    output_cad_table: '/cad/create_cad_table',
    output_summary_report: '/cad/get_drawing_stats',
  };

  // Real-time CAD sessions snapshot (like /api/watchdog in KJL Pro Tools)
  app.get('/api/bridge/status', async (_req: Request, res: Response) => {
    const started = Date.now();
    const ports = Array.from(
      { length: BRIDGE_PORT_MAX - BRIDGE_PORT_MIN + 1 },
      (_, i) => BRIDGE_PORT_MIN + i
    );
    const snaps = await Promise.all(
      ports.map(async (port) => {
        const base = `http://127.0.0.1:${port}`;
        try {
          const controller = new AbortController();
          const t = setTimeout(() => controller.abort(), 800);
          const headers: Record<string, string> = {};
          const token = readBridgeToken(port);
          if (token) headers['X-KJL-Token'] = token;
          const resp = await fetch(`${base}/cad/state`, { headers, signal: controller.signal });
          clearTimeout(t);
          if (!resp.ok) return null;
          const snap: any = await resp.json().catch(() => null);
          if (!snap || snap.connected === false) return null;
          return { ...snap, baseUrl: base };
        } catch {
          return null;
        }
      })
    );
    const instances = snaps.filter(Boolean) as any[];
    const active = instances.find((i) => i.active_document) || instances[0] || null;
    return res.json({
      connected: instances.length > 0,
      instances,
      active,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - started,
    });
  });

  app.post('/api/bridge/activate-document', async (req: Request, res: Response) => {
    const hostUrl = String(req.body?.hostUrl || '').replace(/\/+$/, '');
    const authToken = String(req.body?.authToken || '').trim();
    const file = String(req.body?.file || req.body?.name || '').trim();
    if (!hostUrl || !file) {
      return res.status(400).json({ error: 'hostUrl et file sont requis.' });
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(`${hostUrl}/cad/activate_document`, {
        method: 'POST',
        headers: bridgeHeaders(hostUrl, authToken),
        signal: controller.signal,
        body: JSON.stringify({ file }),
      });
      clearTimeout(timeout);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.success === false || data.error) {
        return res.status(resp.status >= 400 ? resp.status : 500).json({
          ok: false,
          error: data.error || `Erreur Bridge HTTP ${resp.status}`,
        });
      }
      return res.json({ ok: true, ...data });
    } catch (err: any) {
      return res.status(502).json({
        ok: false,
        error: err?.name === 'AbortError' ? 'Delai depasse.' : `Bridge injoignable (${hostUrl}).`,
      });
    }
  });

  app.get('/api/bridge/logs', async (req: Request, res: Response) => {
    const hostUrl = String(req.query.hostUrl || '').replace(/\/+$/, '');
    let remoteLogs: any[] = [];
    if (hostUrl) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1200);
        const resp = await fetch(`${hostUrl}/api/diagnostics/logs`, {
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (resp.ok) {
          const data = await resp.json().catch(() => ({}));
          if (Array.isArray(data.logs)) remoteLogs = data.logs;
        }
      } catch {
        // Remote bridge offline; return server buffer only
      }
    }
    return res.json({ logs: [...remoteLogs, ...bridgeTerminalBuffer].slice(0, 150) });
  });

  app.delete('/api/bridge/logs', (_req: Request, res: Response) => {
    bridgeTerminalBuffer.length = 0;
    return res.json({ ok: true });
  });

  app.post('/api/bridge/probe', async (req: Request, res: Response) => {
    const rawHost = String(req.body?.hostUrl || 'http://127.0.0.1:5055').replace(/\/+$/, '');
    const authToken = String(req.body?.authToken || '').trim();
    const autoScanPorts = Boolean(req.body?.autoScanPorts);
    const started = Date.now();

    const candidateHosts = [rawHost];
    if (autoScanPorts) {
      for (let p = BRIDGE_PORT_MIN; p <= BRIDGE_PORT_MAX; p++) {
        const candidate = `http://127.0.0.1:${p}`;
        if (!candidateHosts.includes(candidate)) candidateHosts.push(candidate);
      }
    }

    let lastError = `Bridge KJLProToolsBridge non detecte sur ${rawHost}.`;
    for (const candidateHost of candidateHosts) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1500);
        const resp = await fetch(`${candidateHost}/cad/health`, {
          method: 'GET',
          headers: bridgeHeaders(candidateHost, authToken),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data.connected !== false) {
          const acadVersion = data.autocad_version || data.acadVersion || '';
          pushBridgeTerminalLog(
            'INFO',
            'BridgeProbe',
            `Connecte sur ${candidateHost} (AutoCAD ${acadVersion || 'inconnu'}, PID ${data.process_id ?? '?'})`,
            undefined,
            undefined,
            undefined
          );
          return res.json({
            connected: true,
            hostUrl: candidateHost,
            activeDocument: data.active_document || data.activeDocument || undefined,
            acadVersion: acadVersion || undefined,
            processId: data.process_id,
            port: data.port,
            latencyMs: Date.now() - started,
            checkedAt: new Date().toISOString(),
          });
        }
        lastError =
          resp.status === 401
            ? `HTTP 401 sur ${candidateHost} — token X-KJL-Token invalide ou absent.`
            : `HTTP ${resp.status} sur ${candidateHost}`;
      } catch (err: any) {
        lastError =
          err?.name === 'AbortError'
            ? `Timeout (>1.5s) sur ${candidateHost}`
            : `Connexion refusee sur ${candidateHost}`;
      }
    }

    pushBridgeTerminalLog(
      'WARN',
      'BridgeProbe',
      `Bridge hors ligne (${rawHost})`,
      lastError,
      'BRIDGE_UNREACHABLE'
    );
    return res.json({
      connected: false,
      hostUrl: rawHost,
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
      error: `${lastError}. Verifiez que KJLProToolsBridge est charge (NETLOAD) dans AutoCAD.`,
    });
  });

  app.post('/api/bridge/execute', async (req: Request, res: Response) => {
    const hostUrl = String(req.body?.hostUrl || 'http://127.0.0.1:5055').replace(/\/+$/, '');
    const authToken = String(req.body?.authToken || '').trim();
    const { node, inputPayload } = req.body ?? {};
    const nodeLabel = String(node?.label || node?.type || 'Node');
    const nodeType = String(node?.type || '');
    const cadRoute = NODE_TO_CAD_ROUTE[nodeType];

    // Local-only node types (logic, scripts, exports) — no AutoCAD round-trip
    if (!cadRoute) {
      return res.json({
        ok: true,
        output: inputPayload ?? {},
        message: `Noeud local « ${nodeLabel} » — aucune action AutoCAD.`,
        skipped: true,
      });
    }

    if (nodeType === 'action_cad_script') {
      const lang = String(node?.config?.language || 'python').toLowerCase();
      if (lang !== 'autolisp') {
        return res.status(422).json({
          ok: false,
          error: `Les scripts ${lang} ne sont pas executables dans AutoCAD via le bridge .NET.`,
          errorCode: 'SCRIPT_UNSUPPORTED',
        });
      }
    }

    const payload = {
      ...(node?.config && typeof node.config === 'object' ? node.config : {}),
      ...(inputPayload && typeof inputPayload === 'object' ? inputPayload : {}),
    };

    const attempt = async (targetHost: string) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      try {
        const resp = await fetch(`${targetHost}${cadRoute}`, {
          method: 'POST',
          headers: bridgeHeaders(targetHost, authToken),
          signal: controller.signal,
          body: JSON.stringify(payload),
        });
        const data = await resp.json().catch(() => ({}));
        return { resp, data, netErr: null as any };
      } catch (err: any) {
        return { resp: null as any, data: {} as any, netErr: err };
      } finally {
        clearTimeout(timeout);
      }
    };

    try {
      let usedHost = hostUrl;
      let { resp, data, netErr } = await attempt(hostUrl);

      // Zero-config recovery: configured host unreachable -> scan plugin ports once
      if (netErr && netErr?.name !== 'AbortError') {
        const recovered = await findLiveBridgeHost(authToken);
        if (recovered && recovered !== hostUrl) {
          usedHost = recovered;
          const retry = await attempt(recovered);
          resp = retry.resp;
          data = retry.data;
          netErr = retry.netErr;
        }
      }

      if (netErr) {
        const isAbort = netErr?.name === 'AbortError';
        const errMsg = isAbort
          ? `Delai depasse (>30s) lors de l'execution de « ${nodeLabel} » dans AutoCAD.`
          : `Impossible de joindre le Bridge AutoCAD (${usedHost}). Verifiez X-KJL-Token / NETLOAD.`;
        pushBridgeTerminalLog(
          'ERROR',
          `BridgeExec:${nodeLabel}`,
          errMsg,
          netErr?.stack || String(netErr),
          isAbort ? 'BRIDGE_TIMEOUT' : 'ECONNREFUSED'
        );
        return res.status(502).json({
          ok: false,
          error: errMsg,
          errorCode: isAbort ? 'BRIDGE_TIMEOUT' : 'ECONNREFUSED',
          stackTrace: netErr?.stack || String(netErr),
        });
      }

      const pluginOk = data.success !== false && data.ok !== false && !data.error;
      if (!resp.ok || !pluginOk) {
        const errMsg = data.error || `Erreur Bridge HTTP ${resp.status}`;
        pushBridgeTerminalLog(
          'ERROR',
          `BridgeExec:${nodeLabel}`,
          errMsg,
          undefined,
          data.errorCode || `HTTP_${resp.status}`
        );
        return res.status(resp.status >= 400 ? resp.status : 500).json({
          ok: false,
          error: errMsg,
          errorCode: data.errorCode || `HTTP_${resp.status}`,
          stackTrace: data.stackTrace,
        });
      }
      pushBridgeTerminalLog('INFO', `BridgeExec:${nodeLabel}`, `OK via ${cadRoute} (${usedHost})`);
      return res.json({
        ok: true,
        output: data.output ?? data.result ?? data,
        message: data.message || `Execute sur AutoCAD via ${cadRoute}`,
        bridgeRoute: cadRoute,
        hostUrl: usedHost,
      });
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      const errMsg = isAbort
        ? `Delai depasse (>30s) lors de l'execution de « ${nodeLabel} » dans AutoCAD.`
        : `Erreur interne Bridge (${hostUrl}).`;
      pushBridgeTerminalLog(
        'ERROR',
        `BridgeExec:${nodeLabel}`,
        errMsg,
        err?.stack || String(err),
        isAbort ? 'BRIDGE_TIMEOUT' : 'BRIDGE_INTERNAL'
      );
      return res.status(502).json({
        ok: false,
        error: errMsg,
        errorCode: isAbort ? 'BRIDGE_TIMEOUT' : 'BRIDGE_INTERNAL',
        stackTrace: err?.stack || String(err),
      });
    }
  });


  // =========================================================================
  // AUTOCAD VERSION DETECTION & LAUNCHER (ported from KJL Pro Tools 2026)
  // =========================================================================
  function execText(file: string, args: string[], timeoutMs = 8000): Promise<string> {
    return new Promise((resolve, reject) => {
      execFile(file, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
        if (err) reject(err);
        else resolve(String(stdout || ''));
      });
    });
  }

  function stableId(exePath: string): string {
    let h = 0;
    for (let i = 0; i < exePath.length; i++) h = (h * 31 + exePath.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }

  async function runningAcadExePaths(): Promise<Set<string>> {
    const running = new Set<string>();
    if (process.platform !== 'win32') return running;
    try {
      const out = await execText(
        'powershell',
        [
          '-NoProfile', '-Command',
          "Get-Process acad,acadlt -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }",
        ],
        6000
      );
      for (const line of out.split(/\r?\n/)) {
        const p = line.trim();
        if (p) running.add(p.toLowerCase());
      }
    } catch { /* ignore */ }
    return running;
  }

  async function discoverAutocadInstallations(): Promise<any[]> {
    const found = new Map<string, any>();
    const addExe = (exePath: string, installDir: string, source: string) => {
      const norm = path.normalize(exePath);
      if (!fs.existsSync(norm)) return;
      const key = norm.toLowerCase();
      if (found.has(key)) return;
      const dirName = path.basename(installDir);
      const yearMatch = dirName.match(/20\d{2}/);
      const isLT = /\blt\b/i.test(dirName) || /acadlt\.exe$/i.test(norm);
      found.set(key, {
        id: stableId(norm),
        name: dirName.replace(/^Autodesk\s*/i, '').trim() || dirName,
        year: yearMatch ? Number(yearMatch[0]) : null,
        exePath: norm,
        installDir,
        isLT,
        isRunning: false,
        source,
      });
    };

    // 1) Registry: HKLM\SOFTWARE\Autodesk\AutoCAD*
    if (process.platform === 'win32') {
      for (const regKey of [
        'HKLM\\SOFTWARE\\Autodesk\\AutoCAD',
        'HKLM\\SOFTWARE\\Autodesk\\AutoCAD LT',
      ]) {
        try {
          const out = await execText('reg', ['query', regKey, '/s', '/v', 'AcadLocation'], 8000);
          for (const line of out.split(/\r?\n/)) {
            const m = line.match(/AcadLocation\s+REG_(?:EXPAND_)?SZ\s+(.+)/i);
            if (m) {
              const dir = m[1].trim().replace(/^"|"$/g, '');
              for (const exe of ['acad.exe', 'acadlt.exe']) {
                const exePath = path.join(dir, exe);
                if (fs.existsSync(exePath)) addExe(exePath, dir, 'registry');
              }
            }
          }
        } catch { /* key absent */ }
      }
    }

    // 2) Filesystem scan under Autodesk folders
    const roots = [
      process.env.ProgramFiles,
      process.env.ProgramW6432,
      process.env['ProgramFiles(x86)'],
      process.env.SystemDrive ? `${process.env.SystemDrive}\\Autodesk` : null,
    ].filter((r): r is string => Boolean(r));
    for (const root of roots) {
      const acadRoot = root.toLowerCase().endsWith('autodesk') ? root : path.join(root, 'Autodesk');
      try {
        if (!fs.existsSync(acadRoot)) continue;
        for (const entry of fs.readdirSync(acadRoot, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          if (!/autocad|civil|architecture|mep|plant\s*3d/i.test(entry.name)) continue;
          const dir = path.join(acadRoot, entry.name);
          for (const exe of ['acad.exe', 'acadlt.exe']) {
            const exePath = path.join(dir, exe);
            if (fs.existsSync(exePath)) addExe(exePath, dir, 'filesystem');
          }
        }
      } catch { /* ignore */ }
    }

    // 3) Running flag
    const running = await runningAcadExePaths();
    for (const v of found.values()) {
      v.isRunning = running.has(String(v.exePath).toLowerCase());
    }
    return Array.from(found.values()).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }

  async function bridgeInstancesSnapshot(): Promise<any[]> {
    try {
      const ports = Array.from({ length: BRIDGE_PORT_MAX - BRIDGE_PORT_MIN + 1 }, (_, i) => BRIDGE_PORT_MIN + i);
      const snaps = await Promise.all(
        ports.map(async (port) => {
          try {
            const controller = new AbortController();
            const t = setTimeout(() => controller.abort(), 500);
            const headers: Record<string, string> = {};
            const token = readBridgeToken(port);
            if (token) headers['X-KJL-Token'] = token;
            const resp = await fetch(`http://127.0.0.1:${port}/cad/state`, { headers, signal: controller.signal });
            clearTimeout(t);
            if (!resp.ok) return null;
            const snap: any = await resp.json().catch(() => null);
            return snap && snap.connected !== false ? { ...snap, baseUrl: `http://127.0.0.1:${port}` } : null;
          } catch { return null; }
        })
      );
      return snaps.filter(Boolean);
    } catch { return []; }
  }

  app.get('/api/autocad/versions', async (_req: Request, res: Response) => {
    try {
      const versions = await discoverAutocadInstallations();
      const instances = await bridgeInstancesSnapshot();
      const runningExes = new Set(instances.map((i) => String(i.exe_path || '').toLowerCase()).filter(Boolean));
      for (const v of versions) {
        v.bridgeConnected = runningExes.has(String(v.exePath).toLowerCase());
      }
      return res.json({ success: true, platform: process.platform, versions });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || 'Detection impossible.' });
    }
  });

  app.post('/api/launch_autocad', async (req: Request, res: Response) => {
    if (process.platform !== 'win32') {
      return res.status(400).json({ success: false, error: 'Lancement AutoCAD disponible uniquement sous Windows.' });
    }
    const versionId = String(req.body?.versionId || req.body?.id || '').trim();
    if (!versionId) return res.status(400).json({ success: false, error: 'versionId requis.' });

    const versions = await discoverAutocadInstallations();
    const target = versions.find((v) => v.id === versionId);
    if (!target) return res.status(404).json({ success: false, error: 'Version AutoCAD introuvable.' });

    const exePath = String(target.exePath);
    const baseName = path.basename(exePath).toLowerCase();
    if (!['acad.exe', 'acadlt.exe'].includes(baseName)) {
      return res.status(403).json({ success: false, error: 'Executable non autorise.' });
    }
    if (!fs.existsSync(exePath)) {
      return res.status(404).json({ success: false, error: 'Executable introuvable.' });
    }
    const normExe = exePath.toLowerCase();

    // Case 1: bridge already connected on this exe -> focus via plugin /cad/focus_window
    const instances = await bridgeInstancesSnapshot();
    const matched = instances.find((i) => String(i.exe_path || '').toLowerCase() === normExe);
    if (matched?.baseUrl) {
      try {
        await fetch(`${matched.baseUrl}/cad/focus_window`, {
          method: 'POST',
          headers: bridgeHeaders(matched.baseUrl),
          body: JSON.stringify({ maximize: false }),
        });
      } catch { /* ignore */ }
      pushBridgeTerminalLog('INFO', 'Launcher', `Basculement vers session active : ${target.name} (port ${matched.port})`);
      return res.json({ success: true, action: 'focused', bridgeConnected: true, switchedInstance: matched, version: target });
    }

    // Case 2: process running without bridge -> OS focus
    try {
      const psScript =
        `Add-Type -Name U32 -Namespace W -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);'; ` +
        `$p = Get-Process acad,acadlt -ErrorAction SilentlyContinue | Where-Object { $_.Path -ieq '${exePath.replace(/'/g, "''")}' } | Select-Object -First 1; ` +
        `if ($p -and $p.MainWindowHandle -ne 0) { [W.U32]::SetForegroundWindow($p.MainWindowHandle) | Out-Null; 'FOCUSED' } else { 'NOTFOUND' }`;
      const out = await execText('powershell', ['-NoProfile', '-Command', psScript], 8000).catch(() => '');
      if (out.includes('FOCUSED')) {
        pushBridgeTerminalLog('INFO', 'Launcher', `AutoCAD deja ouvert mis au premier plan : ${target.name}`);
        return res.json({ success: true, action: 'focused', bridgeConnected: false, version: target });
      }
    } catch { /* fallthrough to launch */ }

    // Case 3: launch new process detached
    try {
      const child = spawn(exePath, [], {
        cwd: target.installDir || path.dirname(exePath),
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();
      pushBridgeTerminalLog('INFO', 'Launcher', `Lancement de ${target.name} (PID ${child.pid})`);
      return res.json({ success: true, action: 'launched', pid: child.pid, version: target });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: `Impossible de demarrer ${target.name} : ${err?.message || err}` });
    }
  });

  // Vite Dev Middleware or Production Static Assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  // Auto-connect / auto-launch the CAD bridge on startup (zero manual steps)
  const autoStartBridge = async () => {
    if (process.env.KJL_AUTO_BRIDGE === '0') return;
    try {
      const instances = await bridgeInstancesSnapshot();
      if (instances.length > 0) {
        console.log(
          `  AutoCAD bridge connecte : ${instances.map((i) => i.baseUrl).join(', ')}`
        );
        return;
      }
      const versions = await discoverAutocadInstallations();
      const acad = versions.filter((v) =>
        ['acad.exe', 'acadlt.exe'].includes(path.basename(String(v.exePath)).toLowerCase())
      );
      if (!acad.length) {
        console.log('  Aucun AutoCAD detecte — le bridge restera inactif.');
        return;
      }
      acad.sort((a, b) => String(b.name).localeCompare(String(a.name)));
      const target = acad.find((v) => v.isRunning) || acad[0];
      const child = spawn(String(target.exePath), [], {
        cwd: target.installDir || path.dirname(String(target.exePath)),
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();
      console.log(
        `  AutoCAD lance automatiquement (${target.name}, PID ${child.pid}) — le bridge KJL se connectera au chargement du plugin.`
      );
    } catch (err) {
      console.log('  Auto-bridge: verification au demarrage impossible.', err);
    }
  };

  const server = app.listen(PORT, '0.0.0.0', () => {
    const cyan = '\x1b[36m';
    const reset = '\x1b[0m';
    console.log(`\n  ${cyan}➜${reset}  Local:   ${cyan}http://localhost:${PORT}/${reset}`);
    const nets = Object.values(os.networkInterfaces())
      .flat()
      .filter((n): n is os.NetworkInterfaceInfo => Boolean(n && n.family === 'IPv4' && !n.internal))
      .map((n) => n.address);
    for (const ip of nets) {
      console.log(`  ${cyan}➜${reset}  Network: ${cyan}http://${ip}:${PORT}/${reset}`);
    }
    console.log('');
    setTimeout(autoStartBridge, 4000);
  });
  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use. Stop the other process or set PORT env.`);
    } else {
      console.error('Server error:', err);
    }
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
