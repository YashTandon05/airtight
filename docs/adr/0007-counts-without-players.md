# Keep daily counts and no record of players

We want to know whether people revise, come back and bring friends. The usual way is to give everyone an ID and keep their history, but that would outlast the midnight reset. Airtight counts each day’s play while the game is still saved. The daily cleanup then keeps the counts and deletes everything they came from.

## Consequences

- Whatever isn’t counted before the cleanup is gone. A new question can only be answered for days that come after it.
- Once a day is cleaned up, nothing on the server connects its players to anyone who plays later. The browser keeps the date of its last score for 30 days. A score counts as a return if that was an earlier day with real players too. The cookie holds no ID. It misses anyone who clears it, changes browser or stays away for longer.
- Within one day, Airtight remembers which guests opened a friend’s link before playing, but not whose link it was. The cleanup deletes that too.
- Whoever plays before real players have the link is rehearsing. A whole day is one or the other, and that’s settled once someone submits a rule. Changing the setting later can’t turn a rehearsal into evidence.
