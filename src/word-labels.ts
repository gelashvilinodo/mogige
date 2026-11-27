export type Difficulty = "easy" | "medium" | "hard";
export const difficultyNames = {
  easy: "მარტივი",
  medium: "საშუალო",
  hard: "რთული",
};
export const categoryNames = {
  animals: "ცხოველები",
  food: "საკვები",
  objects: "ნივთები",
  people: "პროფესიები",
  places: "ადგილები",
  characters: "პერსონაჟები",
  ideas: "მოქმედებები და სიტუაციები",
};
export type Category = keyof typeof categoryNames;
