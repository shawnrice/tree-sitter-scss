# tree-sitter-scss

A [tree-sitter](https://github.com/tree-sitter/tree-sitter) grammar for
[SCSS](https://sass-lang.com/documentation), built for high-fidelity structural
tooling — its parse trees are checked against the [Dart Sass](https://sass-lang.com)
reference compiler rather than tuned only for syntax highlighting. It is the SCSS
grammar used by the [Mergiraf](https://mergiraf.org/) syntax-aware merge driver.

## Features

- **Modern CSS.** `@layer`, `@container` (including named queries), `@scope`,
  `:has()`, native nesting, and Media Queries Level 4 range syntax
  (`@media (width >= 600px)`).
- **SCSS values, parsed faithfully.** `#{…}` interpolation in declaration values
  and custom properties (`--c: #{$token}`); maps with space-separated and
  trailing-comma values; namespaced variables (`vars.$x`, `-ns.$x`).
- **Operators interpreted like Dart Sass.** Unary minus vs. subtraction
  (`-$x` vs `$a - $b` vs `$a -$b`), modulo vs. the percentage unit
  (`$a % $b` / `$a%$b` vs `50%`), and logical `and`/`or`/`not` — each
  cross-checked by compiling the same source through Dart Sass.
- **The full Sass surface.** `@use`/`@forward` (`as`/`with`/`show`/`hide`),
  `@for … to`, list `@each`, variadic params (`$a...`) and spread args,
  `@include … using (…)`, namespaced `@include`, fractional keyframe selectors,
  `!default`/`!global`/`!optional`, nested properties, and more.
- **Exercised on real code.** Parses without errors across thousands of `.scss`
  files from production codebases, alongside its own corpus test suite.

## Building

The grammar is `grammar.js` (a JavaScript DSL) plus a hand-written C external
scanner in `src/scanner.c`; `tree-sitter generate` compiles them to
`src/parser.c`. The CSS layer it builds on is vendored under
`vendor/`, so generation needs no network access:

```sh
tree-sitter generate
tree-sitter test
```

Consuming the grammar needs none of the above — the Rust crate
(`bindings/rust`, `Cargo.toml`) builds the committed `src/parser.c` directly,
with no Node or vendored sources required:

```sh
cargo test
```

## Credits & license

[MIT](LICENSE). This grammar builds on the CSS grammar from
[tree-sitter-css-orchard](https://codeberg.org/grammar-orchard/tree-sitter-css-orchard)
(vendored under `vendor/`, MIT) and originated from
[tree-sitter-grammars/tree-sitter-scss](https://github.com/tree-sitter-grammars/tree-sitter-scss)
(MIT). Copyright is retained by the original authors; subsequent changes
© Shawn Rice.
