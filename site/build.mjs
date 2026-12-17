// site/build.mjs
// 2026: builds _site/ for GitHub Pages (and for `npm start`):
//   _site/index.html, _site/dist/*.js   - the app itself, as it runs locally
//   _site/under-the-hood.html           - the explanation page; its data (the code of every stage) is taken from
//                                         the git history, so the page always shows what was really committed.
// Run after `npm run build` (the `site` script does both). Needs the full history (CI: fetch-depth: 0).
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '_site');

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).replace(/\r\n/g, '\n');
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');

// The stages are found by the commit message: the hashes change if the history is ever rewritten.
// Stages 1-3 have an exact `subject`. Stage 4 is found by the start of the message (`subjectPrefix`): it was merged as a
// squash commit, and GitHub adds " (#N)" to the title of those. The last commit with that prefix is taken, because
// the files of the stage are read from it.
const STAGES = [
    { id: 'stage1', subject: 'initial commit', title: 'Stage 1 — vanilla JavaScript',
      files: ['index.html', 'src/character.js', 'src/app.js'] },
    { id: 'stage2', subject: 'JS Project Stage 2', title: 'Stage 2 — modules and async',
      files: ['src/api.js', 'src/ui.js', 'src/app.js', 'src/character.js'] },
    { id: 'stage3', subject: 'JS Project Stage 3', title: 'Stage 3 — the move to TypeScript',
      files: ['tsconfig.json', 'src/types.ts', 'src/character.ts', 'src/api.ts', 'src/ui.ts', 'src/app.ts'] },
    { id: 'stage4', subjectPrefix: '2026_rpg-tracker-app_Stage-4', title: 'Stage 4 — a habit tracker',
      files: ['src/types.ts', 'src/game.ts', 'src/save.ts', 'src/controller.ts', 'src/ui.ts', 'src/app.ts', 'src/api.ts', 'test/game.test.mjs'] },
];

function stageData() {
    let log;
    try {
        log = git('log', '--reverse', '--format=%H%x09%h%x09%ad%x09%s', '--date=format:%Y-%m-%d %H:%M');
    } catch {
        return { available: false, stages: [] };
    }
    const commits = log.trim().split('\n').map((line) => {
        const [sha, short, date, subject] = line.split('\t');
        return { sha, short, date, subject };
    });
    const stages = STAGES.map((stage) => {
        const commit = stage.subject
            ? commits.find((c) => c.subject === stage.subject)
            : commits.findLast((c) => c.subject.startsWith(stage.subjectPrefix));
        if (!commit) return { ...stage, missing: true };
        const files = stage.files.map((path) => ({ path, code: git('show', `${commit.sha}:${path}`) }));
        // only the blank lines around are removed: the first line keeps its leading space like the others
        const stat = git('show', '--stat', '--format=', commit.sha).replace(/^\n+|\s+$/g, '');
        return { id: stage.id, title: stage.title, short: commit.short, date: commit.date, subject: commit.subject, files, stat };
    });
    return { available: true, stages, commits: commits.map(({ short, date, subject }) => ({ short, date, subject })) };
}

const data = {
    history: stageData(),
    // the 2026 version: the TypeScript sources and what tsc generated from them
    now: {
        src: ['src/types.ts', 'src/character.ts'].map((path) => ({ path, code: read(path) })),
        dist: ['dist/types.js', 'dist/character.js'].map((path) => ({ path, code: read(path) })),
    },
};

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'dist'), { recursive: true });
cpSync(join(root, 'index.html'), join(out, 'index.html'));
for (const f of readdirSync(join(root, 'dist'))) cpSync(join(root, 'dist', f), join(out, 'dist', f));

const template = read('site/under-the-hood.html');
// `<` is escaped so that "</script>" inside the code cannot close the script tag of the page
const json = JSON.stringify(data).replace(/</g, '\\u003c');
if (!template.includes('__PAGE_DATA__')) throw new Error('site/under-the-hood.html: no __PAGE_DATA__ placeholder');
writeFileSync(join(out, 'under-the-hood.html'), template.replace('__PAGE_DATA__', () => json));

console.log(`_site built: index.html, dist/ (${readdirSync(join(out, 'dist')).length} files), under-the-hood.html` +
    (data.history.available ? ` (${data.history.stages.filter((s) => !s.missing).length} stages from git)` : ' (no git history)'));
