import { words as bank } from "../../words";
import { difficulties, type Difficulty, validWord } from "./game";
// Extra single words, mostly long ones, so the harder levels have plenty to
// offer. Spaces are not allowed in this game.
const extra =
  "კალკულატორი,უნივერსიტეტი,ჰელიკოპტერი,მოტოციკლეტი,სამზარეულო,ფორტეპიანო,თერმომეტრი,ენციკლოპედია,მატარებელი,კოსმონავტი,არქიტექტორი,პროგრამისტი,ჟურნალისტი,ფოტოაპარატი,ლაბორატორია,მათემატიკა,კალათბურთი,მზესუმზირა,კონდიციონერი,ბაბუაწვერა,ფოთოლცვენა,ხელთათმანი,ნავსადგური,ავტოსადგური,ელექტროსადგური,მეტროპოლიტენი,სასტუმრო,რესტორანი,კროკოდილი,ხელსახოცი,ქარიშხალი,მიწისძვრა,გეოგრაფია,ფრენბურთი,მარგალიტი,ბრილიანტი,გაზაფხული,შემოდგომა,შადრევანი,აკვარიუმი,ავტობუსი,შოკოლადი,სათამაშო,ჩოგბურთი,ხელბურთი,ჩემოდანი,ზარდახშა,აბაზანა,ჭიამაია,ზამთარი,ქურთუკი,შარვალი,გვირილა";
// Character names are left out: proper nouns make poor hangman words.
export const hangmanWords = [
  ...new Set(
    [
      ...bank.filter((w) => w.category !== "characters").map((w) => w.text),
      ...extra.split(","),
    ].map((w) => w.toLocaleLowerCase("ka")),
  ),
].filter(validWord);
export function wordsFor(difficulty: Difficulty) {
  const { min, max } = difficulties[difficulty];
  return hangmanWords.filter((w) => w.length >= min && w.length <= max);
}
