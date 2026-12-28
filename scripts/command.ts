// How a command that uses the database ends.

/** Prints the answer and exits. An idle database connection would keep the program open for ten more seconds. */
export function finish(answer: string) {
  process.stdout.write(`${answer}\n`, () => process.exit());
}

/** Prints why the command stopped, and fails. If every address of a host refuses a connection, the error has only a code. */
export function fail(error: unknown) {
  const { message, code } = error as NodeJS.ErrnoException;
  process.stderr.write(`${message || code}\n`, () => process.exit(1));
}
