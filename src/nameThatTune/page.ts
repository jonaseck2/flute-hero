import { LIBRARY } from '../library/songs';
import { LEVELS } from '../game/levels';
import { playSong } from '../audio/synth';
import { excerpt, makeQuiz, report, versionSong, type Answer, type QuizItem } from './quiz';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const title = (id: string) => LIBRARY.find((s) => s.id === id)?.title ?? id;
const IDK = 'unknown';

let quiz: QuizItem[] = [];
let at = 0;
let listener = '';
const answers: Answer[] = [];
let synth: { stop(): void } | null = null;

function stopSynth(): void {
  synth?.stop();
  synth = null;
}

function show(): void {
  stopSynth();
  const item = quiz[at]!;
  $('progress').textContent = `${at + 1} of ${quiz.length}`;
  const box = $('choices');
  box.innerHTML = '';
  for (const id of [...item.choices, IDK]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.choice = id;
    b.textContent = id === IDK ? "I don't know" : title(id);
    b.onclick = () => answer(id);
    box.append(b);
  }
}

function play(): void {
  stopSynth();
  const item = quiz[at]!;
  const song = LIBRARY.find((s) => s.id === item.songId)!;
  synth = playSong(excerpt(versionSong(song, item.version, LIBRARY)), LEVELS.easy.tempo);
}

function answer(choice: string): void {
  const item = quiz[at]!;
  answers.push({
    songId: item.songId, version: item.version, self: item.self, answer: choice,
    correct: choice === item.songId, listener,
  });
  at++;
  if (at < quiz.length) show();
  else finish();
}

function finish(): void {
  stopSynth();
  $('quiz').hidden = true;
  $('end').hidden = false;
  const rep = report(answers);
  $('summary').innerHTML = rep.versions
    .map((v) => `<p>${v.version}: ${v.correct} of ${v.asked} named correctly</p>`).join('');
  $('results').innerHTML =
    '<tr><th>Song</th><th>Version</th><th>Self</th><th>Your answer</th><th></th></tr>' +
    answers.map((a) => `<tr data-row><td>${esc(title(a.songId))}</td><td>${a.version}</td><td>${a.self.toFixed(2)}</td>` +
      `<td>${a.answer === IDK ? "I don't know" : esc(title(a.answer))}</td>` +
      `<td class="${a.correct ? 'pass' : 'fail'}">${a.correct ? 'right' : 'wrong'}</td></tr>`).join('');
}

$('begin').onclick = () => {
  listener = ($<HTMLInputElement>('listener').value.trim() || 'anonymous');
  quiz = makeQuiz(LIBRARY, Date.now() & 0x7fffffff);
  at = 0;
  $('intro').hidden = true;
  $('quiz').hidden = false;
  show();
};
$('play').onclick = play;
$('download').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(answers, null, 1)], { type: 'application/json' }));
  a.download = `name-that-tune-${listener.replace(/[^\w-]+/g, '_')}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
