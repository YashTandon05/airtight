export function Masthead() {
  return (
    <header className="masthead">
      <svg
        className="brand" role="img" aria-label="Airtight" viewBox="-3 -2 162 55"
        fill="none" stroke="currentColor" strokeWidth="6.7" strokeLinecap="round" strokeLinejoin="round"
      >
        <g transform="translate(7 0) skewX(-8)">
          <path d="M4 35 16 9Q17 7 18 9L28 35M9 25H24M37 18V35M47 18V35M47 26Q48 17 56 18M67 10V30Q67 36 73 34M61 19H73M82 18V35" />
          <path d="M105 18V35Q105 48 91 42M105 26.5a8.8 8.8 0 1 1-17.6 0 8.8 8.8 0 1 1 17.6 0M115 8V35M115 26Q115 18 122 18Q129 18 129 26V35" />
          <path d="M139 10V30Q139 36 145 34M134 19H145" />
          <path d="M37 8.5h.01M82 8.5h.01" stroke="var(--red)" strokeWidth="8" />
        </g>
      </svg>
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
