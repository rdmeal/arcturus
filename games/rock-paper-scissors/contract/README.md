# @arcturus/rock-paper-scissors-contract

Rock-paper-scissors' game contract as zod schemas, shared by the game's service and its core agents. Only those two packages may import it ([Give each core game a contract package its service and agents share](../../../docs/adr/0081-give-each-core-game-a-shared-contract-package.md)). It holds the game contract's shapes, never game logic.

## Exports

- **`gameOptionKey`**, and its type **`GameOptionKey`:** the keys of the game's options. So far only `rounds`, the number of rounds in a match.

## Testing

It has no tests of its own: it holds only schemas, which the game service's tests exercise.
