import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { nlpRepository } from './src/nlp/nlpRepository';
import type { NlpContextPayload, NlpInterpretProposal } from './src/nlp/types';
import { WORKFLOW_NODE_DESCRIPTORS } from './src/workflow/nodeRegistry';

const PORT = 3000;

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
      for (let p = 5055; p <= 5062; p++) {
        const candidate = `http://127.0.0.1:${p}`;
        if (!candidateHosts.includes(candidate)) candidateHosts.push(candidate);
      }
    }

    const headers: Record<string, string> = {};
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

    let lastError = `Bridge local non détecté sur ${rawHost}.`;
    for (const candidateHost of candidateHosts) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1500);
        const resp = await fetch(`${candidateHost}/api/health`, {
          method: 'GET',
          headers,
          signal: controller.signal,
        });
        clearTimeout(timeout);
        const data = await resp.json().catch(() => ({}));
        if (resp.ok) {
          pushBridgeTerminalLog(
            'INFO',
            'BridgeProbe',
            `Connecté sur ${candidateHost} (${data.acadVersion || data.version || 'AutoCAD'})`,
            undefined,
            undefined,
            data.targetFramework
          );
          return res.json({
            connected: true,
            hostUrl: candidateHost,
            activeDocument: data.activeDocument || data.active_file || undefined,
            acadVersion: data.acadVersion || data.version || undefined,
            targetFramework: data.targetFramework || undefined,
            isCivil3D: Boolean(data.isCivil3D),
            latencyMs: Date.now() - started,
            checkedAt: new Date().toISOString(),
          });
        }
        lastError = `HTTP ${resp.status} sur ${candidateHost}`;
      } catch (err: any) {
        lastError =
          err?.name === 'AbortError'
            ? `Timeout (>1.5s) sur ${candidateHost}`
            : `Connexion refusée sur ${candidateHost}`;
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
      error: `${lastError}. Vérifiez NETLOAD KJLProToolsBridge.dll ou utilisez le mode Simulation.`,
    });
  });

  app.post('/api/bridge/execute', async (req: Request, res: Response) => {
    const hostUrl = String(req.body?.hostUrl || 'http://127.0.0.1:5055').replace(/\/+$/, '');
    const authToken = String(req.body?.authToken || '').trim();
    const { node, inputPayload } = req.body ?? {};
    const nodeLabel = String(node?.label || node?.type || 'Node');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

      const resp = await fetch(`${hostUrl}/api/workflows/execute-node`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({ node, inputPayload }),
      });
      clearTimeout(timeout);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.ok === false) {
        const errMsg = data.error || `Erreur Bridge HTTP ${resp.status}`;
        pushBridgeTerminalLog(
          'ERROR',
          `BridgeExec:${nodeLabel}`,
          errMsg,
          data.stackTrace || data.detail,
          data.errorCode || `HTTP_${resp.status}`,
          data.framework
        );
        return res.status(resp.status >= 400 ? resp.status : 500).json({
          ok: false,
          error: errMsg,
          errorCode: data.errorCode,
          stackTrace: data.stackTrace,
          framework: data.framework,
        });
      }
      pushBridgeTerminalLog('INFO', `BridgeExec:${nodeLabel}`, data.message || 'Exécuté sur AutoCAD');
      return res.json({ ok: true, ...data });
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      const errMsg = isAbort
        ? `Délai dépassé (>10s) lors de l'exécution de « ${nodeLabel} » dans AutoCAD.`
        : `Impossible de joindre le Bridge AutoCAD (${hostUrl}).`;
      pushBridgeTerminalLog(
        'ERROR',
        `BridgeExec:${nodeLabel}`,
        errMsg,
        err?.stack || String(err),
        isAbort ? 'BRIDGE_TIMEOUT' : 'ECONNREFUSED'
      );
      return res.status(502).json({
        ok: false,
        error: errMsg,
        errorCode: isAbort ? 'BRIDGE_TIMEOUT' : 'ECONNREFUSED',
        stackTrace: err?.stack || String(err),
      });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KJL Workflows Studio listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
