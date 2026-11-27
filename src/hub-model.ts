export type GameId = "axlos" | "draw" | "city";
export const games: {
  id: GameId;
  name: string;
  description: string;
  minimum: number;
  tag: string;
}[] = [
  {
    id: "axlos",
    name: "ახლოს ხარ",
    description: "მოიფიქრე სიტყვა. მეგობრები AI-ის მინიშნებებით გამოგიცნობენ.",
    minimum: 3,
    tag: "სიტყვები · AI",
  },
  {
    id: "draw",
    name: "დახატე",
    description: "დახატე თითით, გამოიცანით ხმამაღლა — ერთად ან გუნდებად.",
    minimum: 3,
    tag: "ხატვა · გუნდებიც",
  },
  {
    id: "city",
    name: "ქალაქობანა",
    description: "ერთი ასო, ბევრი პასუხი. ვინ შეავსებს კატეგორიებს პირველი?",
    minimum: 2,
    tag: "სისწრაფე · სიტყვები",
  },
];
export type HubPlayer = { id: string; name: string; online?: boolean };
export type HubState = {
  code: string;
  host: string;
  players: HubPlayer[];
  active?: { game: GameId; run: string; startedAt: number };
  played: { game: GameId; endedAt: number }[];
  expiresAt: number;
  hostMissingAt?: number;
  version: number;
};
export type Session = { id: string; token: string; code: string };
export function playerName(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 40)
    throw Error("ჩაწერე სახელი — მაქსიმუმ 40 სიმბოლო");
  return value.trim();
}
export function gameId(value: unknown): GameId {
  if (!games.some((g) => g.id === value)) throw Error("აირჩიე თამაში");
  return value as GameId;
}
