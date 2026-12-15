# Guide — Test réel KJL Workflows Studio avec AutoCAD

Ce guide décrit la procédure complète pour tester l'application en conditions réelles avec AutoCAD et le plugin **KJLProToolsBridge**.

---

## 1. Démarrage (zéro configuration)

```powershell
npm run dev
```

Au lancement, le serveur effectue automatiquement :

1. **Détection du bridge** — scan des ports `5055` à `5070` à la recherche d'une instance `KJLProToolsBridge` active (`GET /cad/health`, authentification `X-KJL-Token` lue depuis `%LOCALAPPDATA%\KJLProTools\bridge_token_{port}.txt`).
2. **Lancement AutoCAD si nécessaire** — si aucun bridge n'est détecté, la version AutoCAD la plus récente installée est lancée automatiquement. Le plugin se charge au démarrage d'AutoCAD et le bridge devient disponible.
3. **Probe frontend** — l'application web sonde le bridge ~1 s après le chargement et mémorise l'hôte détecté.

> **Option** : pour désactiver le lancement automatique d'AutoCAD, définissez `KJL_AUTO_BRIDGE=0` avant `npm run dev`.

Le terminal affiche :

```
➜  Local:   http://localhost:3000/
➜  Network: http://192.168.x.x:3000/
  AutoCAD bridge connecte : http://127.0.0.1:5055
```

---

## 2. Vérification du bridge dans l'interface

| Élément | Emplacement | Résultat attendu |
|---|---|---|
| **Badge session CAD** | Header (à côté du logo) | `AUTOCAD PRÊT` (vert), `ABSENCE DE DOCUMENT` (orange) ou `AUTOCAD HORS LIGNE` (rouge) |
| **Document actif** | Header | Nom du `.dwg` ouvert + nombre de sessions |
| **Bouton AutoCAD** | Header | Liste des versions installées : `connectée` / `ouverte sans bridge` / `non lancée` |
| **Onglet Bridge & SDK** | Nav | Statut probe + logs terminal bridge |

Le badge interroge `/api/bridge/status` toutes les **2 secondes** — aucune action manuelle requise.

---

## 3. Exécuter un workflow en mode réel

1. Ouvrir **Workflows Studio**.
2. Dans la toolbar, basculer **Mode Réel** (désactiver la simulation/mock).
3. Vérifier que le badge header est vert (`AUTOCAD PRÊT`).
4. Cliquer **Exécuter** — les nœuds CAD sont transmis au plugin via `/api/bridge/execute`.

### Correspondance nœuds → routes plugin

| Nœud Studio | Route AutoCAD (`/cad/*`) |
|---|---|
| `source_scan_blocks` | `/cad/scan_blocks` |
| `source_fetch_layers` | `/cad/fetch_layers` |
| `action_create_layer` | `/cad/apply_layers` |
| `action_colorize_blocks` | `/cad/colorize_selected_blocks` |
| `action_highlight_blocks` | `/cad/highlight_blocks` |
| `action_replace_blocks` | `/cad/replace_blocks` |
| `action_purge_blocks` | `/cad/purge_unused_blocks` |
| `action_drawing_cleanup` | `/cad/run_drawing_cleanup` |
| `action_cad_command` / `action_cad_script` | `/cad/execute_cad_command` |
| `output_zoom_entities` | `/cad/zoom_entity` |
| `output_cad_table` | `/cad/create_cad_table` |

Les nœuds `logic_*`, scripts Python/.NET et exports sont évalués **localement** (pas de round-trip AutoCAD).

---

## 4. Gestion des sessions AutoCAD multiples

- **Sélecteur de document** (header) : liste toutes les sessions AutoCAD détectées avec leurs `.dwg` ouverts, version, port et PID. Un clic bascule le document actif via `/cad/activate_document`.
- **Bouton AutoCAD** : permet d'ouvrir une version non lancée, de mettre au premier plan une instance sans bridge (`SetForegroundWindow`), ou de basculer vers une session bridge connectée (`/cad/focus_window`).

---

## 5. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| Badge rouge `AUTOCAD HORS LIGNE` | Plugin non chargé dans AutoCAD | `NETLOAD` du `KJLProToolsBridge.dll`, ou vérifier la suite de démarrage AutoCAD |
| `HTTP 401` dans les logs | Token invalide | Le token est lu automatiquement depuis `%LOCALAPPDATA%\KJLProTools\bridge_token_{port}.txt` — régénéré à chaque démarrage du plugin |
| `ECONNREFUSED` | Bridge sur un port non scanné | Ports couverts : 5055–5070. Si votre plugin utilise un autre port, saisissez-le dans **Bridge & SDK** |
| Nœud en erreur `BRIDGE_TIMEOUT` (>30 s) | Commande AutoCAD longue | Voir le panneau **Logs** pour le détail ; augmenter le timeout si nécessaire |
| Mode réel inactif | `dryRun` encore activé | Basculer le toggle **Mode Réel** dans la toolbar |

> **Important** : après toute modification de `server.ts`, redémarrer `npm run dev` (tsx ne recharge pas les routes serveur à chaud).

---

## 6. Raccourcis clavier

| Touche | Action |
|---|---|
| `Échap` | Annule l'action en cours (connexion de fil, menu), désélectionne le lien puis le nœud — **ferme l'Inspecteur d'étape** |
| `Ctrl+K` | Ouvre/ferme l'assistant NLP global (`Échap` pour fermer) |
| `Suppr` / `Backspace` | Supprime le nœud ou le lien sélectionné |
