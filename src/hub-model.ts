export type GameId = "axlos" | "draw" | "city" | "hangman";
export type GameInfo = {
  id: GameId;
  name: string;
  description: string;
  minimum: number;
  tag: string;
  /** Rough length of one session, shown on the card. */
  duration: string;
  /** One-line pitch in the info dialog. */
  pitch: string;
  /** Short, numbered how-to steps for first-time players. */
  steps: string[];
  /** Optional extra tip shown under the steps. */
  tip?: string;
};
export const games: GameInfo[] = [
  {
    id: "axlos",
    name: "ახლოს ხარ",
    description: "ერთი მალავს სიტყვას, დანარჩენები ეძებენ — AI გეტყვით, რამდენად ცხელა.",
    minimum: 3,
    tag: "სიტყვები · AI",
    duration: "10–20 წთ",
    pitch: "სიტყვების „ცხელა-ცივა“: რაც უფრო ახლოსაა შენი ვარაუდი, მით მაღალია პროცენტი.",
    steps: [
      "ერთი მოთამაშე ჩუმად ირჩევს ერთ ქართულ სიტყვას.",
      "დანარჩენები წერენ ნებისმიერ სიტყვას — საგანს, თვისებას, მოქმედებას.",
      "AI თითოეულს აძლევს 0–99%-ს: მსგავსი საგნები და ზუსტი აღწერა მაღალ პროცენტს იღებს.",
      "ვინც ზუსტ სიტყვას პირველი ჩაწერს, ქულას იღებს და შემდეგ სიტყვას თვითონ მოიფიქრებს.",
    ],
    tip: "ჯერ ფართოდ ეძებე (ცხოველი? საჭმელი?), მერე დააზუსტე — ფერი, ზომა, რას აკეთებს.",
  },
  {
    id: "draw",
    name: "დახატე",
    description: "დახატე თითით, მეგობრები გამოიცნობენ — ხმამაღლა ან ჩაწერით, ერთად ან გუნდებად.",
    minimum: 3,
    tag: "ხატვა · გუნდებიც",
    duration: "15–30 წთ",
    pitch: "მხატვარი ჩუმად ხატავს, ნახატზე ასოები არ შეიძლება — მხოლოდ ხაზები!",
    steps: [
      "მხატვარი იღებს საიდუმლო სიტყვას და ხატავს მას.",
      "დანარჩენები ნახატს ხედავენ ცოცხლად და ცდილობენ გამოცნობას.",
      "ერთად თუ ხართ — უბრალოდ დაიძახეთ. შორს თუ ხართ — ჩაწერეთ ველში და სწორი პასუხი თავისით მოიგებს.",
      "ინდივიდუალურ რეჟიმში თითოეული თავისთვისაა, გუნდურში — გუნდი გუნდის წინააღმდეგ.",
    ],
    tip: "სიტყვა ძალიან რთულია? მხატვარს შეუძლია შეცვალოს, მაგრამ ნახევარ ქულას დაკარგავს.",
  },
  {
    id: "city",
    name: "ქალაქობანა",
    description: "ერთი ასო, ბევრი კატეგორია. ვინ შეავსებს ყველაზე სწრაფად და ორიგინალურად?",
    minimum: 2,
    tag: "სისწრაფე · სიტყვები",
    duration: "5–15 წთ",
    pitch: "კლასიკა: ერთი ასო და კატეგორიები — ქალაქი, სახელი, ცხოველი და სხვა.",
    steps: [
      "ირჩევთ კატეგორიებს და, სურვილისამებრ, ტაიმერს.",
      "ჩნდება შემთხვევითი ასო — ყველა კატეგორიაში ამ ასოზე სიტყვა უნდა ჩაწეროთ.",
      "ვინც პირველი დაასრულებს, აჭერს „სტოპს“ და რაუნდი ყველასთვის მთავრდება.",
      "ყველა თავის პასუხს 0, 5, 10 ან 15 ქულას უწერს — მეგობრებთან შეთანხმებით. რეაქციებით კი ერთმანეთის პასუხებზე იცინით.",
    ],
  },
  {
    id: "hangman",
    name: "ჩამოხრჩობანა",
    description: "ერთი ჩაიფიქრებს სიტყვას, დანარჩენები ასო-ასო ხსნიან — სანამ თოკი არ დაიჭიმა.",
    minimum: 3,
    tag: "ასოები · რიგრიგობით",
    duration: "10–20 წთ",
    pitch: "კლასიკური ჩამოხრჩობანა: ყოველ არასწორ ასოზე შენი კაცუნა ერთი ხაზით ივსება.",
    steps: [
      "ერთი მოთამაშე ირჩევს სიტყვას — შემოთავაზებულს ან საკუთარს.",
      "დანარჩენები რიგრიგობით ირჩევენ ასოს ანბანიდან. სწორი ასო სიტყვაში თავის ადგილას ჩნდება.",
      "ყოველ არასწორ ასოზე შენს ნახატს ემატება ნაწილი. მე-7 შეცდომაზე ჩამოიხრჩობი და რაუნდიდან გადიხარ.",
      "ბოლო ასოს გამხსნელი ან მთლიანი სიტყვის სწორად ჩამწერი იგებს და შემდეგ სიტყვას ჩაიფიქრებს.",
    ],
    tip: "მთლიანი სიტყვის ჩაწერა ნებისმიერ დროს შეგიძლია, მაგრამ შეცდომა რაუნდიდან გაგაგდებს — დარწმუნდი!",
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
