function Wordmark() {
  return (
    <svg className="brand" role="img" aria-label="Airtight" viewBox="-7 -11 640 158" fill="currentColor">
      <defs>
        <g id="airtight-i">
          <path d="M9 56C9 51 8 49 4 48C-2 46 -2 39 6 36L24 30C32 27 36 31 36 37V81C36 92 44 88 44 96C44 101 39 102 33 102H11C4 102 1 101 1 96C1 89 9 92 9 81Z" />
          <ellipse fill="var(--red)" cx="22" cy="10" rx="15" ry="13" transform="rotate(-12 22 10)" />
        </g>
        <path id="airtight-t" d="M18 34C18 27 21 23 25 18L32 10C38 3 45 6 45 13L44 73C44 82 47 86 54 85C59 84 60 80 64 80C70 80 71 88 65 95C60 101 51 104 41 104C27 104 18 97 18 81Z" />
        <g id="airtight-pencil" fill="#fffefa" stroke="#112947" strokeWidth="4.7" strokeLinecap="round" strokeLinejoin="round">
          <path fill="none" stroke="light-dark(transparent, currentColor)" strokeWidth="9" d="M2 5Q2 1 7 1H53L71 10L53 19H7Q2 19 2 15Z" />
          <path fill="var(--sun)" d="M2 5Q2 1 7 1H53L70 10L53 19H7Q2 19 2 15Z" />
          <path fill="var(--red)" d="M2 6Q2 1 7 1H16V19H7Q2 19 2 14Z" />
          <path d="M52 1L71 10L52 19Q46 10 52 1Z" />
          <path fill="#112947" d="M63 6L70 10L63 14Z" />
          <path strokeWidth="4" d="M13 1H21V19H13Z" />
        </g>
      </defs>
      <path fillRule="evenodd" d="M1 95C1 88 8 91 13 79L40 11C43 4 48 1 56 1C64 1 68 5 71 12L98 80C102 90 109 88 109 95Q109 102 98 102H65C58 102 55 99 55 95C55 88 70 91 66 81L63 72H35L32 81C28 92 43 87 43 95Q43 102 32 102H11C5 102 1 100 1 95ZM40 58H59L50 31Q49 29 48 32Z" />
      <use href="#airtight-i" x="111" />
      <path d="M166 55C166 50 165 49 161 47C156 44 157 38 165 35L182 30C189 28 192 30 192 37V44C198 34 204 29 212 29C224 29 228 40 224 51C221 59 212 60 207 55C201 49 193 53 193 66V80C193 91 205 87 205 95Q205 102 194 102H168C161 102 158 100 158 96C158 89 166 91 166 81Z" />
      <use href="#airtight-t" x="234" />
      <use href="#airtight-i" x="314" />
      <path transform="translate(16)" fillRule="evenodd" d="M349 68C349 45 364 30 384 30C397 30 403 36 408 36C413 36 418 30 423 30C428 30 429 33 429 39V98C429 126 413 140 385 140C366 140 349 133 349 122C349 112 362 107 368 116C373 123 376 127 386 127C397 127 402 119 402 106V94C397 100 390 103 381 103C363 103 349 90 349 68ZM377 65C377 82 382 90 390 90C398 90 402 81 402 68C402 53 398 43 389 43C380 43 377 51 377 65Z" />
      <path transform="translate(20)" d="M439 21C439 14 431 17 431 10C431 6 436 4 444 2L456 -1C464 -3 467 -1 467 7L466 41C471 35 479 29 491 29C509 29 516 40 516 59V81C516 90 524 89 524 95C524 100 521 102 515 102H489C484 102 481 100 481 96C481 90 489 90 489 82V61C489 50 486 46 480 46C472 46 466 52 466 64V82C466 90 474 90 474 95C474 100 471 102 465 102H440Q430 102 430 96C430 89 439 91 439 81Z" />
      <use href="#airtight-t" x="550" />
      <use href="#airtight-pencil" transform="translate(234 31) scale(1 1.12) rotate(-6 35 10)" />
      <use href="#airtight-pencil" transform="translate(550 31) scale(1 1.12) rotate(-4 35 10)" />
    </svg>
  );
}

export function Masthead() {
  return (
    <header className="masthead">
      <Wordmark />
      <details>
        <summary>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="10" cy="10" r="8.6" />
            <path d="M7.6 7.5a2.45 2.45 0 1 1 3.8 2.1Q10 10.4 10 11.6M10 14.3v.1" />
          </svg>
          How to play
        </summary>
        <ol>
          <li><strong>Write one rule.</strong> Aim for the goal in 15 words or fewer. Leave out all the banned words.</li>
          <li><strong>Test it.</strong> A judge applies your rule to ten hidden cases. You get a point each time the outcome matches the goal.</li>
          <li><strong>Revise it.</strong> See what slipped through or got blocked. You have three tries. <strong>Your best score counts.</strong></li>
        </ol>
      </details>
    </header>
  );
}
