import type { ReaderHighlight } from "@/components/reader/ReaderWorkspace";

export interface SampleBookContent {
  title: string;
  author: string;
  paragraphs: string[];
  highlights: ReaderHighlight[];
}

export const SAMPLE_BOOKS: Record<string, SampleBookContent> = {
  "demo-1": {
    title: "How to Take Smart Notes",
    author: "Sönke Ahrens",
    paragraphs: [
      "Good notes are not an archive of what you passively read; they are the raw material for thinking. When you read with a pen—or a quiet digital margin—you slow down just enough to separate what sounds clever from what actually changes how you think.",
      "Every highlight should carry a reason. Marking a sentence in amber as an idea, or in rose as a doubt to question later, turns reading from a blur of pages into a conversation across time.",
      "The best retention system does not demand hours of sorting. Review a handful of your own highlights each morning, turn the sharpest insights into simple flashcards, and let spaced repetition do the heavy lifting.",
    ],
    highlights: [
      {
        id: "h1",
        paragraphIndex: 0,
        text: "Good notes are not an archive of what you passively read; they are the raw material for thinking.",
        ink: "idea",
        note: "Core principle: write notes for future thinking, not just storage.",
        isFlashcard: true,
      },
      {
        id: "h2",
        paragraphIndex: 2,
        text: "Review a handful of your own highlights each morning",
        ink: "todo",
      },
    ],
  },
  "demo-2": {
    title: "Meditations",
    author: "Marcus Aurelius",
    paragraphs: [
      "You have power over your mind—not outside events. Realize this, and you will find strength.",
      "Waste no more time arguing about what a good person should be. Be one.",
      "The soul becomes dyed with the colour of its thoughts. Guard what you return to each day.",
    ],
    highlights: [
      {
        id: "h3",
        paragraphIndex: 0,
        text: "You have power over your mind—not outside events.",
        ink: "quote",
        note: "Remind myself before checking the news.",
      },
    ],
  },
  "demo-3": {
    title: "Thinking in Systems",
    author: "Donella Meadows",
    paragraphs: [
      "A system isn't just any old collection of things; it's an interconnected set of elements that is coherently organized in a way that achieves something.",
      "Delays in feedback loops often cause oscillation when corrections are too aggressive.",
      "You can't navigate well in an interconnected, feedback-dominated world unless you take your eyes off short-term events and look for long-term structure.",
    ],
    highlights: [
      {
        id: "h4",
        paragraphIndex: 1,
        text: "Delays in feedback loops often cause oscillation when corrections are too aggressive.",
        ink: "doubt",
      },
    ],
  },
};

export function getSampleBook(id: string): SampleBookContent {
  return (
    SAMPLE_BOOKS[id] ?? {
      title: "Your Study Desk Document",
      author: "Sankalp Reader",
      paragraphs: [
        "Welcome to the Sankalp Reader Study Desk. Select any sentence in this passage to test the four ink highlights—Idea, Quote, Doubt, and To-do—or turn a passage into a flashcard.",
        "Tap the bookmark ribbon in the top-right corner to mark your place, or tap the page background to enter distraction-free focus mode.",
        "Use the sliders in the top bar to switch between Paper, Sepia, and Night themes, or enable Dyslexia mode with Atkinson Hyperlegible.",
      ],
      highlights: [],
    }
  );
}
