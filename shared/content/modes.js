// Game modes are data: the Room reads these flags. Add a mode by adding an entry
// here and (if needed) a small rule hook in shared/sim/Room.js.
export const MODES = {
  freeRoam: {
    id: 'freeRoam', name: 'Adventure', short: 'Adventure',
    desc: 'Explore the whole winter world: quests, secrets, treasure, building and friendly snowball fights. Snow imps cause mischief in the wilds.',
    teams: false, pvp: true, imps: true, quests: true, loot: 'world', respawn: 4, thawAnyone: true,
    timeLimit: 0, scoreLimit: 0, botDefault: 0, arena: false, buildDecay: 0,
  },
  teamBattle: {
    id: 'teamBattle', name: 'Snowball Battle', short: 'Battle',
    desc: 'Team Peppermint vs Team Frost inside Glacier Keep. Freeze the other team 12 times to win. If time runs out, the team that got frozen the most loses. Thaw your teammates!',
    rule: 'First to {n} freezes wins', teams: true, pvp: true, imps: false, quests: false, loot: 'arena', respawn: 5, thawTeam: true,
    timeLimit: 300, scoreLimit: 12, overtime: 60, botDefault: 8, arena: true, buildDecay: 75,
  },
  capturePresent: {
    id: 'capturePresent', name: 'Capture the Present', short: 'Capture',
    desc: "Sneak into the other team's base, grab their giant present and carry it home. First to 3 captures wins!",
    rule: 'First to {n} captures wins', teams: true, pvp: true, imps: false, quests: false, loot: 'arena', respawn: 6, thawTeam: true, objective: 'present',
    timeLimit: 420, scoreLimit: 3, overtime: 60, botDefault: 8, arena: true, buildDecay: 75,
  },
  freezeTag: {
    id: 'freezeTag', name: 'Freeze Tag', short: 'Freeze Tag',
    desc: 'Frozen players stay put until a teammate thaws them (or they wiggle free after a while). Freeze the whole other team to win the round. Best of 5 rounds.',
    rule: 'Best of {r} rounds', teams: true, pvp: true, imps: false, quests: false, loot: 'arena', respawn: 0, selfThaw: 16, thawTeam: true, rounds: 5, objective: 'freezeAll',
    timeLimit: 150, scoreLimit: 3, botDefault: 8, arena: true, buildDecay: 60,
  },
};
export const MODE_LIST = ['freeRoam', 'teamBattle', 'capturePresent', 'freezeTag'];
