"""Rank the works with one new, isolated agent for each work.

    python3 tools/rank_agents.py originality [minutes]     continue from the first work without a rank, until the end or the time limit
    python3 tools/rank_agents.py originality prompt N      print the exact text that agent N received

Each agent is a new process. It has no tools, no files, no memory and no view of another agent, of the scores or of an earlier rank.
The first agent ranks the two earliest works. Each next agent receives only TASK, the current table of older works and the next work. It does not learn how many works come later.
It must compare the new work with every work in the table. The script only checks that the answer is complete and agrees with
its own comparisons next to the place. If the check fails, a new agent gets the same text, and the failed answer stays in the log.
The script never changes a place, a comparison or a reason.

data/rank/<criterion>.tsv          the table: id, work above, work below, reason, comparisons that disagree with the place / comparisons
data/rank/<criterion>-steps.jsonl  every answer of every agent, with the hash of its text"""
import hashlib, json, os, re, subprocess, sys, tempfile, time
MODEL, EFFORT, TRIES = 'opus', 'medium', 6

TASK = """You place one new work in a ranked list of older works. The list goes from the most original work (rank 1) to the least original work.

Originality means how new the idea or the form of a work was at the time of its creation, against everything that people had made before it. Judge the older works in the same way, each at its own time.

Rules
- Use only what existed at the date of the new work. Do not use anything that happened later: not later fame, not influence on later artists, not later words for the style.
- Fame, beauty, skill, message and importance do not count. Age alone does not count for or against a work.
- Accept the order of the older works as it is. You choose only the place of the new work.
- Every place from first to last is possible. Rank 1 means that the new work is more original than every older work.
- If you know a work only a little, judge it by what its title, date, place and medium tell you. Do not invent facts.

Method
1. Compare the new work with EVERY work in the list, one at a time, in the order of the list by date. Do not skip a work and do not group works. Judge each pair on its own, before you think about a place.
2. Then choose the place that agrees best with your comparisons.
3. Then write the reason for this exact place.

Answer in plain text with only these lines:
- One line for each older work: its rank, a tab, + or -, a tab, and the reason for this pair in at most 15 words. Write + if the new work is more original than the older work, and - if it is less original. You must choose one.
- Then one line: PLACE, a tab, and the new rank (1 to {last}). The work that has this rank now moves down by one.
- Then one line: REASON, a tab, and one or two complete sentences with at most 60 words in total. Say what was new in the work and what already existed. Say why it stands below the work directly above it and above the work directly below it, and use their titles, not their ranks. Use simple English, active verbs and the present tense. Do not use dashes or brackets.
"""

FIRST = """You rank two works. Put the more original work first.

Originality means how new the idea or the form of a work was at the time of its creation, against everything that people had made before it. Judge each work at its own time. Fame, beauty, skill, message and importance do not count. Age alone does not count for or against a work. Do not use anything that happened later.

Answer in plain text with only two lines, the more original work first. Each line holds the number of the work (1 or 2), a tab, and the reason for its place in one or two complete sentences with at most 60 words. Use simple English, active verbs and the present tense. Do not use dashes or brackets.

Works: number | title | maker | date | place | medium
"""

def line(w): return ' | '.join((w['title'], w['maker'], w['date'], w['place'], w['medium']))

def prompt(new, order, by):
    rank = {w: i for i, w in enumerate(order, 1)}
    text = TASK.format(last=len(order) + 1)
    if order:
        text += '\nOlder works by date: rank | title | maker | date | place | medium\n' + ''.join(f'{rank[i]} | {line(by[i])}\n' for i in by if i in rank)
        text += '\nThe same works in the order of the ranked list\n' + ''.join(f"{n}. {by[i]['title']}\n" for i, n in rank.items())
    return text + '\nNew work: title | maker | date | place | medium\n' + line(by[new]) + '\n'

def ask(text):
    env = {k: v for k, v in os.environ.items() if k not in ('CLAUDE_CODE_USER_EMAIL', 'CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD', 'CLAUDE_ADDITIONAL_DIRECTORIES', 'CLAUDE_EFFORT')}
    with tempfile.TemporaryDirectory(prefix='a') as empty:
        run = subprocess.run(['claude', '-p', '--model', MODEL, '--effort', EFFORT, '--tools', '', '--safe-mode', '--setting-sources', '', '--strict-mcp-config',
            '--disable-slash-commands', '--no-session-persistence', '--output-format', 'json', '--settings', '{"attribution": {"commit": "", "pr": ""}}', '--system-prompt', 'You judge works of art. Follow the task exactly.'],
            input=text, capture_output=True, text=True, cwd=empty, env=env, timeout=1500)
    out = json.loads(run.stdout)
    if out.get('is_error'): raise RuntimeError(str(out.get('result'))[:300])
    return out['result'], ','.join(out.get('modelUsage', {}))

def read(answer, order, by):
    """Return (rank, reason, comparisons) or the fault."""
    pairs = {}
    for r, sign, why in re.findall(r'^\s*(\d+)\s*[\t|]\s*([+\-−–])\s*[\t|]\s*(\S.*)$', answer, re.M):
        if int(r) in pairs: return f'rank {r} twice'
        pairs[int(r)] = ('+' if sign == '+' else '-', why.strip())
    if set(pairs) != set(range(1, len(order) + 1)): return f'{len(pairs)} comparisons for {len(order)} works'
    place, reason = re.findall(r'^PLACE\s+(\d+)\s*$', answer, re.M), re.findall(r'^REASON\s+(\S.*)$', answer, re.M)
    if len(place) != 1 or len(reason) != 1: return 'no single place and reason'
    place, reason = int(place[0]), reason[0].strip()
    if not 1 <= place <= len(order) + 1: return 'no such rank'
    if place > 1 and pairs[place - 1][0] != '-': return 'the comparison with the work above disagrees with the place'
    if place <= len(order) and pairs[place][0] != '+': return 'the comparison with the work below disagrees with the place'
    if len(reason.split()) < 8 or len(reason.split()) > 75 or not reason.endswith('.'): return 'the reason has a wrong length or end'
    return place, reason, pairs

def log_step(log, **step):
    with open(log, 'a') as f: f.write(json.dumps(step, ensure_ascii=False) + '\n')

def first(works, log):
    """One agent ranks the two earliest works."""
    text = FIRST + ''.join(f'{i} | {line(w)}\n' for i, w in enumerate(works[:2], 1)); answer, model = ask(text)
    log_step(log, step=2, id=works[1]['id'], older=1, prompt_sha256=hashlib.sha256(text.encode()).hexdigest(), model=model, fault='', answer=answer)
    got = re.findall(r'^\s*([12])\s*[\t|]\s*(\S.*)$', answer, re.M); assert sorted(g[0] for g in got) == ['1', '2'], answer
    a, b = (works[int(g[0]) - 1]['id'] for g in got)
    return [[a, '', b, got[0][1], '0/1'], [b, a, '', got[1][1], '0/1']]

def main():
    key, *rest = sys.argv[1:]; path, log = f'data/rank/{key}.tsv', f'data/rank/{key}-steps.jsonl'
    works = sorted(json.load(open('data/curated.json')), key=lambda w: w['year']); by = {w['id']: w for w in works}
    rows = [l.rstrip('\n').split('\t') for l in open(path)] if os.path.exists(path) else []
    if rest[:1] == ['prompt']:
        n = int(rest[1]); older = {w['id'] for w in works[:n - 1]}
        return print(prompt(works[n - 1]['id'], [r[0] for r in rows if r[0] in older], by))   # for N of 3 or more
    end = time.time() + 60 * float(rest[0]) if rest else float('inf')
    if not rows:
        rows = first(works, log); print(rows, flush=True)
        with open(path, 'w') as f: f.write(''.join('\t'.join(r) + '\n' for r in rows))
    for n, w in enumerate(works, 1):
        order = [r[0] for r in rows]
        if w['id'] in order: continue
        if time.time() > end: return print('time limit', len(rows))
        text = prompt(w['id'], order, by); fails = 0
        while True:
            start = time.time()
            try: answer, model = ask(text)
            except Exception as e:      # no answer arrived, so there is nothing to judge or to log
                fails += 1; print(n, 'no answer:', str(e)[:300], flush=True)
                if fails > 8: sys.exit('stopped: the agents do not answer')
                time.sleep(min(600, 15 * 2 ** fails)); continue
            got = read(answer, order, by); fault = got if isinstance(got, str) else ''
            log_step(log, step=n, id=w['id'], older=len(order), prompt_sha256=hashlib.sha256(text.encode()).hexdigest(), model=model, fault=fault, answer=answer)
            if not fault: break
            print(n, w['id'], 'rejected:', fault, flush=True)
            tries = sum(json.loads(l)['id'] == w['id'] for l in open(log))
            if tries >= TRIES: sys.exit(f'stopped: {tries} rejected answers')
        place, reason, pairs = got; against = sum((s == '+') != (r >= place) for r, (s, _) in pairs.items())
        rows.insert(place - 1, [w['id'], order[place - 2] if place > 1 else '', order[place - 1] if place <= len(order) else '', reason, f'{against}/{len(pairs)}'])
        with open(path + '.new', 'w') as f: f.write(''.join('\t'.join(r) + '\n' for r in rows))
        os.replace(path + '.new', path)
        print(n, w['id'], f'rank {place} of {len(rows)}, {against} disagree, {time.time() - start:.0f} s', flush=True)
    print('ALL PLACED')
if __name__ == '__main__': main()
