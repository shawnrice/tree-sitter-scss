# tree-sitter-scss (fork)

[SCSS](https://sass-lang.com/documentation) grammar for
[tree-sitter](https://github.com/tree-sitter/tree-sitter).

This is a **fork** of
[`tree-sitter-grammars/tree-sitter-scss`](https://github.com/tree-sitter-grammars/tree-sitter-scss),
**rebased onto [`tree-sitter-css-orchard`](https://codeberg.org/grammar-orchard/tree-sitter-css-orchard)**
for modern CSS support, with extensive SCSS fixes verified against Dart Sass.
It is primarily intended as a grammar for the
[Mergiraf](https://mergiraf.org/) syntax-aware merge driver.

## What's different from upstream

- **Modern CSS base.** Rebased on css-orchard, so `@layer`, `@container`
  (including named queries), `@scope`, `:has()`, native nesting, and
  Media Queries Level 4 range syntax (`@media (width >= 600px)`) all parse.
- **SCSS value fidelity, matching Dart Sass.** `#{…}` interpolation in
  declaration values and custom properties (`--c: #{$token}`); SCSS maps
  (including space-separated and trailing-comma values); namespaced variables
  (`vars.$x`, `-ns.$x`).
- **Operators interpreted like Dart Sass.** Unary minus vs. subtraction
  (`-$x` vs `$a - $b` vs `$a -$b`), modulo vs. the percentage unit
  (`$a % $b` / `$a%$b` vs `50%`), logical `and`/`or`/`not` — all
  cross-checked by compiling the same input through Dart Sass.
- **Full Sass surface.** `@use`/`@forward` (`as`/`with`/`show`/`hide`),
  `@for … to`, list `@each`, variadic params (`$a...`) and spread args,
  `@include … using (…)`, namespaced `@include`, `!default`/`!global`/
  `!optional`, nested properties, and more.
- **Battle-tested.** Parses **0 errors across 1434 real `.scss` files** from
  two production codebases; 90 corpus tests.

## Layers

The grammar lives in `grammar.js` (a JavaScript DSL) plus a hand-written C
external scanner in `src/scanner.c`; `tree-sitter generate` compiles them to
`src/parser.c`. Tests are tree-sitter corpus files under `test/corpus/`.

## Building

The grammar extends css-orchard at the JS level, so regenerating needs that
grammar available to `require()`. css-orchard is not on npm, so it is pulled
from its Codeberg git repository:

```sh
npm install --ignore-scripts   # fetches tree-sitter-css-orchard's grammar.js
tree-sitter generate
tree-sitter test
```

The Rust crate (`bindings/rust`, `Cargo.toml`) builds the committed
`src/parser.c` directly and does **not** need css-orchard or Node:

```sh
cargo test
```

## License

[MIT](LICENSE) — original grammar © Amaan Qureshi and the tree-sitter-grammars
contributors; fork changes © Shawn Rice.
