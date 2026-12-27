# Notes on the originality rank

## Problem found by the owner on 27 December 2026, for the next run

The agents look too closely at exact pairs of works. They do not judge by the general spirit of the list.

- The justification must not mention any other work of art.
- It must speak only about the work itself, and how original it was in its own context at the time of its creation.
- After that judgement, the agent chooses the place in the existing list.

Cause: the task text in `tools/rank_agents.py` asks why the work stands below the work above it and above the work below it, with their titles.

Decision: the current run finishes without a change. The owner then evaluates the result and decides if the run must repeat.
