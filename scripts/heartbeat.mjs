// Garde le projet Supabase actif : lancé tous les jours par .github/workflows/base.yml.
// Supabase met en pause un projet gratuit qui n'a pas assez d'activité sur une semaine. Quelques lectures par semaine
// n'ont pas suffi (pause en décembre 2026) : on fait donc chaque jour de vraies écritures dans la base, en ajoutant
// puis en retirant une ligne de la table des favoris (le site ignore cette ligne : ce n'est pas une étape).
// Si la base ne répond pas, le script échoue pour que GitHub prévienne par e-mail.
import { PUBLIC_HEADERS, REST } from '../src/data/supabase.js';

const ROW = 'battement-automatique';
const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

async function call(path, options = {}) {
  const response = await fetch(`${REST}/${path}`, {
    ...options,
    headers: { ...PUBLIC_HEADERS, 'Content-Type': 'application/json', ...options.headers },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`${path.split('?')[0]} a répondu ${response.status}`);
  return response;
}

async function beat() {
  await call('favoris?on_conflict=place', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify([{ place: ROW }]) });
  const regions = await (await call('regions?select=id')).json();
  const places = await (await call('etapes?select=id')).json();
  await call(`favoris?place=eq.${ROW}`, { method: 'DELETE' });
  return `${regions.length} régions, ${places.length} étapes`;
}

let last;
for (let attempt = 1; attempt <= 4; attempt++) {
  try {
    console.log(`Base active : écriture et lecture réussies (${await beat()}).`);
    process.exit(0);
  } catch (error) {
    last = error;
    console.warn(`Essai ${attempt} : ${error.message}.`);
    if (attempt < 4) await pause(30);
  }
}
console.error(
  `::error title=La base Supabase ne répond pas::${last.message}. Le projet est peut-être en pause : ouvrir le tableau de bord Supabase et cliquer sur « Restore project ». En attendant, le site affiche sa copie de secours et le back office est indisponible.`,
);
process.exit(1);
