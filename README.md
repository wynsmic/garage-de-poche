# Garage de Poche

Toute l’équipe du garage dans ton ordi : un coup de main malin pour réparer toi-même, mieux et moins cher.

Pour chaque voiture, des dossiers ; pour chaque dossier, quatre agents IA qui se passent le relais :

| Onglet | Agent | Reçoit | Produit |
|---|---|---|---|
| 1. Diagnostic | Conseiller technico-commercial (chat en streaming) | véhicule, moyens, budget, conversation | plan d'action **fonctionnel** (mis à jour en direct via un outil) |
| 2. Plan d'action | Chef mécanicien → relu par un chef d'atelier | + plan fonctionnel, extrait de conversation | opérations techniques chiffrées, cochables, totaux vs budget |
| 3. Courses | Acheteur (recherche web limitée à des marchands vérifiés) | + opérations cochées | liste de pièces OE / équipementier avec liens et prix |
| 4. Notices DIY | Formateur | + opération, pièces achetées | notice pas à pas, sécurité, critères d'arrêt |

Quand un onglet amont change, l'onglet aval est signalé « à mettre à jour » (versions suivies côté serveur).

## Démarrer

```bash
npm install
# renseigner OPENAI_API_KEY (ou ANTHROPIC_API_KEY) dans apps/server/.env
npm run dev            # API sur :8787, interface sur http://localhost:5173
```

Sans clé, l'interface fonctionne (véhicules, dossiers, cases à cocher) mais les agents répondent par une erreur explicite.

## Architecture

```
packages/shared   Contrat d'API : types partagés front/back (aucune logique métier)
apps/server       Hono + SDK OpenAI et Anthropic
  agents/         un fichier par agent + prompts + schémas Zod des livrables
  ai/             port LLM (llm.ts), un adaptateur par fournisseur (providers/), contexte inter-onglets
  domain/         règles calculées : totaux, péremption des onglets, étape atteinte
  routes/         HTTP + flux SSE des agents
  storage/        JsonStore (fichier local, écritures sérialisées) derrière une interface Store
apps/web          React + Vite + TanStack Query
  components/     coquille : bandeau véhicules, dossiers, espace de travail, UI de base
  features/       un dossier par onglet
  lib/            client API typé, lecture SSE, hooks de requêtes
```

Principes : le serveur calcule, le front affiche ; chaque agent livre un résultat structuré via un outil validé par Zod ; le VIN et la plaque restent locaux et ne sont jamais envoyés aux agents (la lecture de carte grise n'extrait que les caractéristiques du véhicule).

Fournisseur : OpenAI (`OPENAI_MODEL`, défaut `gpt-5.5`) ou Anthropic (`CLAUDE_MODEL`, défaut `claude-opus-5-5`), choisi selon la clé présente ou forcé par `LLM_PROVIDER`. Ajouter un fournisseur = un fichier dans `ai/providers/` implémentant `LlmProvider`. Données : `apps/server/data/db.json` (supprime-le pour repartir des données de départ).
