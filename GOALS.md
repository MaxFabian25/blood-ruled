# Goals and design principles

## Goals

**blood-ruled becomes the leading open source project for its function:** keeping the rules of a field in one place, for Blood programs. Reading, error messages, JSON Schema and test data all follow a rule that is written once.

A wrong result is repaired first, such as a value that is read although it breaks its rule. After that, the higher goal goes first.

1. **Somebody else can use it.** Proof: a project outside this account names `ruled` in its `package.blood`.
2. **Real programs run on it.** Proof: the programs that name `ruled`.

## Design principles

1. **It keeps the rules of a field and does nothing else.** We give up features that would make it an engine.
2. **It uses what Blood's own team ships.** When the standard library does a part of this, ours goes. We give up control of that part.
