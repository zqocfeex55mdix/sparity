# sparity

`sparity` turns newline-delimited event logs into something you can read. Each line is
one JSON object; the CLI parses them, drops nothing silently, and prints a table you can
scan. Built for shell-profile telemetry dumps that get shipped around as `.log` files.

## Behaviour

- one JSON object per line, blank lines become issues with a line number
- `event` and `id` are required strings, everything else is optional
- `ts` is optional, missing or non-numeric timestamps fall back to 0 and print as `no-timestamp`
- unknown top-level keys are dropped, unknown `payload` keys are kept and listed in the table
- malformed JSON is reported, never thrown, so one bad line does not kill the run
- `--event delta` filters before counting, so counts always match what you see

## Usage

```sh
node --experimental-strip-types src/cli.ts stream.log --event delta --limit 5
```

```
event   id        ts                       payload-keys
delta   evt-1042  2024-05-02T09:11:03.000Z command,duration_ms
delta   evt-1043  no-timestamp             command

2 record(s), 1 issue(s) [delta=2]
```

Read from stdin with `-`:

```sh
tail -f ~/.local/state/profile.log | node --experimental-strip-types src/cli.ts - --ids
```

## Caveats

- the whole file is held in memory; fine for megabytes, not for gigabytes
- timestamps are assumed to be epoch milliseconds
- output is tab separated, so piping into `column -t` helps

## Tests

```sh
npm test
```
