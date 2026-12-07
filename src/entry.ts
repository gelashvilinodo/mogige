const game = location.pathname.match(/^\/play\/(axlos|draw|city|hangman|mission)$/)?.[1];
// Each game is a separately loaded entry, including its own stylesheet. Keeping
// the loaders separate also prevents a conditional import from sharing CSS deps.
const loaders = {
  axlos: () => import("./main"),
  draw: () => import("./games/draw/main"),
  city: () => import("./games/city/main"),
  hangman: () => import("./games/hangman/main"),
  mission: () => import("./games/mission/main"),
  hub: () => import("./hub"),
};
if (game && window.parent === window) {
  const room = new URLSearchParams(location.search).get("room");
  location.replace(room && /^\d{4}$/.test(room) ? `/?room=${room}` : "/");
} else {
  void loaders[(game || "hub") as keyof typeof loaders]();
}
