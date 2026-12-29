"use client";

import { useRef } from "react";
import { useEntrance } from "../useEntrance";
import { CUT, LetterLine, LetterSide } from "./StallWord";
import type { WordKey } from "./letters";

/** A section's heading on its word: the word fills the section's width, its line stretched between two letters, and the
    heading stands on that line like goods on a table (under the word on narrow screens). The line stretches once, the
    first time it is on screen. `gloss`: what the Arabic word means, on the English page. */
export function WordHead({ word, gloss, children }: { word: WordKey; gloss?: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEntrance(box, 1900);
  const { right, left } = CUT[word];
  return (
    <div className="wh" ref={box} style={{ "--r": right.width, "--l": left.width } as React.CSSProperties}>
      <div className="wh__h">{children}</div>
      <div className="wh__word" aria-hidden="true">
        <LetterSide side={right} />
        <span className="wh__gap">
          <span className="wh__line">
            <LetterLine />
          </span>
          <span className="wh__end">
            <LetterSide side={left} />
          </span>
        </span>
        {/* keeps the room the last letters take */}
        <span className="wh__room" />
      </div>
      {gloss && <p className="wh__gloss">{gloss}</p>}
    </div>
  );
}
