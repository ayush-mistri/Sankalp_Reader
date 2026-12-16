import { Suspense } from "react";
import { ReaderWorkspace, type ReaderHighlight } from "@/components/reader/ReaderWorkspace";

const SAMPLE_BOOKS: Record<
  string,
  { title: string; author: string; paragraphs: string[]; highlights: ReaderHighlight[] }
> = {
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
};

function ReaderSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 space-y-5">
      <div className="h-8 w-2/3 animate-pulse rounded-[10px] bg-[var(--border)]" />
      <div className="h-4 w-1/3 animate-pulse rounded-[8px] bg-[var(--border)]" />
      <div className="h-64 w-full animate-pulse rounded-[14px] bg-[var(--border)]" />
    </div>
  );
}

async function ReaderContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const book = SAMPLE_BOOKS[id] ?? {
    title: "Your Reading Desk Document",
    author: "Sankalp Reader",
    paragraphs: [
      "Welcome to the Sankalp Reader Reading Desk. Switch cleanly between Slide mode, continuous Scroll, and original PDF Page View using the reading rail.",
      "Tap the bookmark icon in the top-right corner to pin your Silk Ribbon and jump straight back to this page from your 3D oak bookcase.",
      "Open the side tools to browse Contents, search inside the book, tap any word for quick definitions, listen with Read Aloud, or switch between Paper, Sepia, and Night themes.",
    ],
    highlights: [],
  };

  return (
    <ReaderWorkspace
      bookId={id}
      title={book.title}
      author={book.author}
      paragraphs={book.paragraphs}
      initialHighlights={book.highlights}
    />
  );
}

export default function ReaderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ReaderSkeleton />}>
      <ReaderContent params={params} />
    </Suspense>
  );
}
