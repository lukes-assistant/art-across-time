"""Rank the works with one new, isolated agent for each work.

    python3 tools/rank_agents.py originality-2 [minutes]    continue from the first work without a rank, until the end or the time limit
    python3 tools/rank_agents.py originality-2 prompt N    print the exact text that agent N received

Each agent is a new process. It has no tools, no files, no memory and no view of another agent, of the scores or of an earlier rank.
The first agent ranks the two earliest works. Each next agent receives only the task text, the current table of older works and the next work. It does not learn how many works come later.
It reads the list, writes a reason, puts the work into the list and returns the updated list.
The script only checks that the reason exists and that the older works did not change. If the check fails, a new agent gets the
same text, and the failed answer stays in the log. The script never changes a place or a reason.

data/rank/<criterion>.tsv          the table: id, work above, work below, reason
data/rank/<criterion>-steps.jsonl  every answer of every agent, with the hash of its text"""
import hashlib, json, os, re, subprocess, sys, tempfile, time
MODEL, EFFORT, TRIES = 'opus', 'high', 6

TASK = """You place one new work in a ranked list of older works. The list goes from the most original work (rank 1) to the least original work.

Originality means how new the idea or the form of a work was at the time of its creation, against everything that people had made before it. Judge the older works in the same way, each at its own time.

Rules
- Use only what existed at the date of the new work. Do not use anything that happened later: not later fame, not influence on later artists, not later words for the style.
- Fame, beauty, skill, message and importance do not count. Age alone does not count for or against a work.
- Accept the order of the older works as it is. You choose only the place of the new work.
- Every place from first to last is possible. Rank 1 means that the new work is more original than every older work.
- If you know a work only a little, judge it by what its title, date, place and medium tell you. Do not invent facts.

Method
1. Read the whole list and compare the new work with the older works.
2. Write the reason for its place.
3. Put the new work into the list at that place.

Answer in plain text with only these parts:
- One line: REASON, a tab, and one or two complete sentences with at most 60 words in total. Say what was new in the work and what already existed. Say why it stands below the work directly above it and above the work directly below it, and use their titles, not their ranks. Use simple English, active verbs and the present tense. Do not use dashes or brackets.
- One line: LIST
- Then the complete updated list, one work on each line: the rank, a full stop, a space and the exact title. Do not change the order of the older works and do not leave out a work.
"""

# originality-2: the reason speaks only about the work itself, and the place follows from it
TASK_2 = """You place one new work in a ranked list of older works. The list goes from the most original work (rank 1) to the least original work.

Originality means how new the idea or the form of a work was at the time of its creation, against everything that people had made before it. Judge the older works in the same way, each at its own time.

Rules
- Use only what existed at the date of the new work. Do not use anything that happened later: not later fame, not influence on later artists, not later words for the style.
- Fame, beauty, skill, message and importance do not count. Age alone does not count for or against a work.
- Accept the order of the older works as it is. You choose only the place of the new work.
- Every place from first to last is possible. Rank 1 means that the new work is more original than every older work.
- If you know a work only a little, judge it by what its title, date, place and medium tell you. Do not invent facts.

Method
1. Think only about the new work. Judge how original it was in its own context, at the time and place of its creation.
2. Write this judgement as the justification.
3. Read the whole list and understand its general spirit: what kind of originality stands high, in the middle and low.
4. Put the new work into the list at the place that fits your judgement.

Answer in plain text with only these parts:
- One line: REASON, a tab, and the justification in one or two complete sentences with at most 60 words in total. Speak only about the new work: what was new in it, what people already did at that time, and how original this makes it. Do not mention any other work of art, the list, a rank or a place in the list. Use simple English, active verbs and the present tense. Do not use dashes or brackets.
- One line: LIST
- Then the complete updated list, one work on each line: the rank, a full stop, a space and the exact title. Do not change the order of the older works and do not leave out a work.
"""

FIRST = """You rank two works. Put the more original work first.

Originality means how new the idea or the form of a work was at the time of its creation, against everything that people had made before it. Judge each work at its own time. Fame, beauty, skill, message and importance do not count. Age alone does not count for or against a work. Do not use anything that happened later.

Answer in plain text with only two lines, the more original work first. Each line holds the number of the work (1 or 2), a tab, and the reason for its place in one or two complete sentences with at most 60 words. Use simple English, active verbs and the present tense. Do not use dashes or brackets.

Works: number | title | maker | date | place | medium
"""

FIRST_2 = FIRST.replace('the reason for its place in one or two complete sentences with at most 60 words.', 'the justification in one or two complete sentences with at most 60 words. The justification speaks only about that work: what was new in it, what people already did at that time, and how original this makes it. It does not mention any other work of art or a rank.')
assert FIRST_2 != FIRST
TASKS = {'originality': (TASK, FIRST), 'originality-2': (TASK_2, FIRST_2)}

def line(w): return ' | '.join((w['title'], w['maker'], w['date'], w['place'], w['medium']))

def prompt(task, new, order, by):
    return (task + '\nThe list: rank. title | maker | date | place | medium\n' + ''.join(f'{i}. {line(by[w])}\n' for i, w in enumerate(order, 1))
        + '\nNew work: title | maker | date | place | medium\n' + line(by[new]) + '\n')

def ask(text):
    env = {k: v for k, v in os.environ.items() if k not in ('CLAUDE_CODE_USER_EMAIL', 'CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD', 'CLAUDE_ADDITIONAL_DIRECTORIES', 'CLAUDE_EFFORT')}
    with tempfile.TemporaryDirectory(prefix='a') as empty:
        run = subprocess.run(['claude', '-p', '--model', MODEL, '--effort', EFFORT, '--tools', '', '--safe-mode', '--setting-sources', '', '--strict-mcp-config',
            '--disable-slash-commands', '--no-session-persistence', '--output-format', 'json', '--settings', '{"attribution": {"commit": "", "pr": ""}}', '--system-prompt', 'You judge works of art. Follow the task exactly.'],
            input=text, capture_output=True, text=True, cwd=empty, env=env, timeout=1500)
    out = json.loads(run.stdout)
    if out.get('is_error'): raise RuntimeError(str(out.get('result'))[:300])
    return out['result']

def read(answer, new, order, by):
    """Return (rank, reason) or the fault."""
    head, _, tail = answer.partition('\nLIST')
    reason = re.findall(r'^REASON\s+(\S.*)$', head, re.M)
    if len(reason) != 1: return 'no single reason'
    reason = reason[0].strip()
    if not 8 <= len(reason.split()) <= 75 or not reason.endswith('.'): return 'the reason has a wrong length or end'
    listed = [m.strip() for m in re.findall(r'^\s*\d+\.\s+(.*)$', tail, re.M)]
    if listed.count(by[new]['title']) != 1: return 'the new work is not in the list once'
    place = listed.index(by[new]['title']) + 1; listed.pop(place - 1)
    if listed != [by[w]['title'] for w in order]: return 'the older works changed'
    return place, reason

def log_step(log, **step):
    with open(log, 'a') as f: f.write(json.dumps(step, ensure_ascii=False) + '\n')

def first(task, works, log):
    """One agent ranks the two earliest works."""
    text = task + ''.join(f'{i} | {line(w)}\n' for i, w in enumerate(works[:2], 1)); answer = ask(text)
    log_step(log, step=2, id=works[1]['id'], older=1, prompt_sha256=hashlib.sha256(text.encode()).hexdigest(), fault='', answer=answer)
    got = re.findall(r'^\s*([12])\s*[\t|]\s*(\S.*)$', answer, re.M); assert sorted(g[0] for g in got) == ['1', '2'], answer
    a, b = (works[int(g[0]) - 1]['id'] for g in got)
    return [[a, '', b, got[0][1]], [b, a, '', got[1][1]]]

def main():
    key, *rest = sys.argv[1:]; path, log = f'data/rank/{key}.tsv', f'data/rank/{key}-steps.jsonl'
    task, first_task = TASKS[key]; works = sorted(json.load(open('data/curated.json')), key=lambda w: w['year']); by = {w['id']: w for w in works}
    rows = [l.rstrip('\n').split('\t') for l in open(path)] if os.path.exists(path) else []
    if rest[:1] == ['prompt']:
        n = int(rest[1]); older = {w['id'] for w in works[:n - 1]}
        return print(prompt(task, works[n - 1]['id'], [r[0] for r in rows if r[0] in older], by))   # for N of 3 or more
    end = time.time() + 60 * float(rest[0]) if rest else float('inf')
    if not rows:
        rows = first(first_task, works, log); print(rows, flush=True)
        with open(path, 'w') as f: f.write(''.join('\t'.join(r) + '\n' for r in rows))
    for n, w in enumerate(works, 1):
        order = [r[0] for r in rows]
        if w['id'] in order: continue
        if time.time() > end: return print('time limit', len(rows))
        text = prompt(task, w['id'], order, by); fails = 0
        while True:
            start = time.time()
            try: answer = ask(text)
            except Exception as e:      # no answer arrived, so there is nothing to judge or to log
                fails += 1; print(n, 'no answer:', str(e)[:300], flush=True)
                if fails > 8: sys.exit('stopped: the agents do not answer')
                time.sleep(min(600, 15 * 2 ** fails)); continue
            got = read(answer, w['id'], order, by); fault = got if isinstance(got, str) else ''
            log_step(log, step=n, id=w['id'], older=len(order), prompt_sha256=hashlib.sha256(text.encode()).hexdigest(), fault=fault, answer=answer)
            if not fault: break
            print(n, w['id'], 'rejected:', fault, flush=True)
            tries = sum(json.loads(l)['id'] == w['id'] for l in open(log))
            if tries >= TRIES: sys.exit(f'stopped: {tries} rejected answers')
        place, reason = got
        rows.insert(place - 1, [w['id'], order[place - 2] if place > 1 else '', order[place - 1] if place <= len(order) else '', reason])
        with open(path + '.new', 'w') as f: f.write(''.join('\t'.join(r) + '\n' for r in rows))
        os.replace(path + '.new', path)
        print(n, w['id'], f'rank {place} of {len(rows)}, {time.time() - start:.0f} s', flush=True)
    print('ALL PLACED')
if __name__ == '__main__': main()
