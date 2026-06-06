/**
 * @file SCSS grammar for tree-sitter
 * @author Amaan Qureshi <amaanq12@gmail.com>
 * @license MIT
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const CSS = require('./vendor/tree-sitter-css-orchard/grammar.js');

module.exports = grammar(CSS, {
  name: 'scss',

  externals: ($, original) => original.concat([
    $._concat,
    $._unary_minus,
    $._modulo,
  ]),

  conflicts: ($, original) => original.concat([
    // `(ident: value)` is ambiguous between an SCSS map entry and a CSS
    // feature query (e.g. `@media (min-width: 1px)`); GLR + context resolves it.
    [$.feature_query, $._map_entry],
    // Our nested-property declaration form (`ident: { ... }`) overlaps with the
    // base grammar's `_property_name`; GLR + context disambiguates.
    [$._property_name, $.declaration],
    // `$a -$b`: after a value, the `_unary_minus` token is binary subtraction
    // (preferred via `binary_expression`'s precedence) rather than a new
    // `unary_expression` list element. At expression start only unary applies.
    [$._value, $.unary_expression],
    // `:nth-child(...)` arguments may match either the strict `An+B` notation or
    // the permissive generic value list; GLR explores both.
    [$.pseudo_class_nth_child_arguments, $._value],
  ]),

  rules: {
    _top_level_item: ($, original) => choice(
      original,
      ';',
      $.container_statement,
      $.postcss_statement,
      $.use_statement,
      $.forward_statement,
      $.mixin_statement,
      $.include_statement,
      $.function_statement,
      $.return_statement,
      $.extend_statement,
      $.error_statement,
      $.warn_statement,
      $.debug_statement,
      $.at_root_statement,
      $.if_statement,
      $.each_statement,
      $.for_statement,
      $.while_statement,
    ),

    _block_item: ($, original) => choice(
      original,
      // A stray `;` (empty statement), e.g. after a `}`.
      ';',
      $.container_statement,
      $.mixin_statement,
      $.include_statement,
      $.function_statement,
      $.return_statement,
      $.extend_statement,
      $.error_statement,
      $.warn_statement,
      $.debug_statement,
      $.at_root_statement,
      $.if_statement,
      $.each_statement,
      $.for_statement,
      $.while_statement,
    ),

    // Selectors

    _selector: ($, original) => choice(
      original,
      alias($._concatenated_identifier, $.tag_name),
      $.placeholder,
    ),

    class_selector: $ => prec(1, seq(
      optional($._selector),
      choice('.', $.nesting_selector),
      alias(choice($.identifier, $._concatenated_identifier), $.class_name),
    )),

    // Keep the base grammar's selector-accepting pseudo-classes (`:not(...)`,
    // `:has`, `:is`, ...) so they can take a nested selector, but route every
    // other pseudo-class (including `:nth-child`) through the permissive generic
    // arguments so SCSS extras work: an interpolated class name (`:#{$state}`),
    // interpolation in `nth` (`:nth-child(#{$i})`), and `An+B` with a minus
    // (`:nth-child(4n - 3)`), none of which the base grammar's strict `nth` rule
    // accepts.
    pseudo_class_selector: $ => prec.right(seq(
      optional($._selector),
      alias($._pseudo_class_selector_colon, ':'),
      choice(
        seq(
          alias(choice('has', 'not', 'is', 'where', 'host', 'host-context'), $.class_name),
          alias($.pseudo_class_with_selector_arguments, $.arguments),
        ),
        // `nth-*` accepts either the base grammar's strict `An+B` notation (which
        // covers a leading-minus coefficient like `-n + 2`) or the permissive
        // generic arguments (which cover `4n - 3` and interpolation `#{$i}`).
        seq(
          alias(choice('nth-child', 'nth-last-child', 'nth-of-type', 'nth-last-of-type'), $.class_name),
          choice(
            alias($.pseudo_class_nth_child_arguments, $.arguments),
            alias($.pseudo_class_arguments, $.arguments),
          ),
        ),
        seq(
          alias(choice($.identifier, $._concatenated_identifier), $.class_name),
          optional(alias($.pseudo_class_arguments, $.arguments)),
        ),
      ),
    )),

    // Declarations

    declaration: $ => seq(
      alias(
        choice($.identifier, $.variable, $._concatenated_identifier),
        $.property_name,
      ),
      ':',
      choice(
        seq(
          $._value,
          repeat(seq(optional(','), $._value)),
          // `!important` (from CSS) plus the SCSS-only `!default` / `!global`
          // flags. Multiple may combine, e.g. `$x: 1 !default !global;`.
          repeat(choice($.important, $.default, $.global)),
          ';',
        ),
        // Nested properties, e.g. `font: { weight: bold; size: 1px; }`.
        $.block,
      ),
    ),

    default: _ => '!default',

    global: _ => '!global',

    // Allow a trailing comma in a selector list (`.a, .b, { ... }`), which
    // Dart Sass accepts but the base grammar does not.
    selectors: $ => seq(sep1(',', $._selector), optional(',')),

    // Allow fractional (`50.001%`) and interpolated keyframe selectors, which
    // the base grammar (integer-only) rejects.
    keyframe_block: $ => seq(
      sep1(',', choice($.from, $.to, $.integer_value, $.float_value, $.interpolation)),
      $.block,
    ),

    // A `@container` query may be preceded by a container name, e.g.
    // `@container sidebar (max-width: 420px)` (the base grammar only handles the
    // anonymous form via a generic at-rule).
    container_statement: $ => seq(
      '@container',
      optional($.identifier),
      $._query,
      $.block,
    ),

    // Media queries

    _query: ($, original) => choice(
      original,
      prec(-1, $.interpolation),
      $.range_query,
    ),

    // Media Queries Level 4 range syntax, e.g. `(width >= 600px)` or
    // `(200px <= width <= 600px)`. (Not yet in the base CSS grammar.)
    range_query: $ => seq(
      '(',
      $._value,
      choice('<', '>', '<=', '>='),
      $._value,
      optional(seq(choice('<', '>', '<=', '>='), $._value)),
      ')',
    ),

    // Property Values

    _value: ($, original) => choice(
      original,
      prec(-1, choice(
        $.nesting_selector,
        $._concatenated_identifier,
        $.list_value,
        $.map_value,
      )),
      $.unary_expression,
      $.unary_not_expression,
      $.variable,
    ),

    // Unary negation, e.g. `-$x` or `-(1 + 2)`. The leading `-` is the external
    // `_unary_minus` token, which the scanner only produces when the `-` is
    // immediately followed by `$` or `(` — so `$a - $b` stays binary
    // subtraction and `-10px` / `-webkit-x` / `-fn()` are unaffected.
    unary_expression: $ => seq(
      $._unary_minus,
      choice($.variable, $.parenthesized_value),
    ),

    // SCSS allows several comma-separated imports in one `@import`, each with
    // optional trailing media queries (e.g. `@import "a", "b";` or
    // `@import url("x.css") print;`).
    import_statement: $ => seq(
      '@import',
      sep1(',', seq($._value, repeat($._query))),
      ';',
    ),

    use_statement: $ => seq(
      '@use',
      $._value,
      optional(seq('as', choice('*', $.identifier))),
      optional(seq('with', $.configuration)),
      ';',
    ),

    forward_statement: $ => seq(
      '@forward',
      $._value,
      optional(seq('as', alias(token(seq(/[a-zA-Z_][a-zA-Z0-9_-]*/, '*')), $.identifier))),
      optional(seq(choice('show', 'hide'), sep1(',', choice($.identifier, $.variable)))),
      optional(seq('with', $.configuration)),
      ';',
    ),

    // The `with (...)` configuration map shared by `@use` and `@forward`.
    configuration: $ => seq(
      '(',
      sep1(',', alias($._configuration_entry, $.argument)),
      optional(','),
      ')',
    ),

    _configuration_entry: $ => seq(
      field('name', $.variable),
      ':',
      field('value', $._value),
      optional($.default),
    ),

    mixin_statement: $ => seq(
      '@mixin',
      field('name', $.identifier),
      optional($.parameters),
      $.block,
    ),

    include_statement: $ => prec.right(seq(
      '@include',
      // The mixin name may be namespaced by a module, e.g. `@include mixins.foo`.
      optional(seq($.identifier, '.')),
      $.identifier,
      optional(alias($._include_arguments, $.arguments)),
      // `using (...)` binds the parameters of the mixin's `@content` block.
      optional(seq('using', $.parameters)),
      // The trailing `;` may be omitted for the last statement in a block.
      optional(choice($.block, ';')),
    )),

    _include_arguments: $ => seq(
      token.immediate('('),
      sep1(',', alias($._include_argument, $.argument)),
      token.immediate(')'),
    ),

    _include_argument: $ => seq(
      optional(seq(field('name', $.variable), ':')),
      field('value', $._value),
      // Spread a list/map into positional/keyword args, e.g. `@include m($v...)`.
      optional('...'),
    ),

    function_statement: $ => seq(
      '@function',
      field('name', $.identifier),
      optional($.parameters),
      $.block,
    ),

    // The list may be empty, e.g. `@mixin m()` / `@function f()`.
    parameters: $ => seq('(', optional(sep1(',', $.parameter)), ')'),

    parameter: $ => seq(
      $.variable,
      optional(choice(
        seq(':', field('default', $._value)),
        // Variadic / rest parameter, e.g. `@mixin m($args...)`.
        '...',
      )),
    ),

    return_statement: $ => seq('@return', $._value, ';'),

    extend_statement: $ => seq(
      '@extend',
      choice($._value, $.class_selector, $.placeholder),
      optional(alias('!optional', $.optional)),
      ';',
    ),

    error_statement: $ => seq('@error', $._value, ';'),

    warn_statement: $ => seq('@warn', $._value, ';'),

    debug_statement: $ => seq('@debug', $._value, ';'),

    at_root_statement: $ => seq(
      '@at-root',
      optional(choice($._selector, $._value)),
      $.block,
    ),

    if_statement: $ => seq(
      '@if',
      field('condition', $._value),
      $.block,
      repeat($.else_if_clause),
      optional($.else_clause),
    ),

    else_if_clause: $ => seq(
      '@else',
      'if',
      field('condition', $._value),
      $.block,
    ),

    else_clause: $ => seq('@else', $.block),

    each_statement: $ => seq(
      '@each',
      optional(seq(field('key', $.variable), ',')),
      field('value', $.variable),
      'in',
      // The iterable may be a bare space- or comma-separated list, e.g.
      // `@each $i in 1 2 3` or `@each $c in red, green`.
      seq($._value, repeat(seq(optional(','), $._value))),
      $.block,
    ),

    for_statement: $ => seq(
      '@for',
      $.variable,
      'from',
      field('from', $._value),
      // `through` is inclusive, `to` is exclusive of the upper bound.
      choice('through', 'to'),
      field('through', $._value),
      $.block,
    ),

    while_statement: $ => seq('@while', $._value, $.block),

    call_expression: $ => seq(
      alias(choice($.identifier, $.plain_value), $.function_name),
      alias($._call_arguments, $.arguments),
    ),

    // Function-call arguments. Mirrors the base grammar's `arguments` shape for
    // positional values, but (unlike CSS) each may be named (`$color: grey`) or
    // spread (`$list...`), e.g. `rgba($color: grey, $alpha: 10%)`.
    _call_arguments: $ => seq(
      token.immediate('('),
      optional(seq(
        sep1(choice(',', ';'), seq(
          optional(seq(field('name', $.variable), ':')),
          repeat1($._value),
          optional('...'),
        )),
        optional(','),
      )),
      ')',
    ),

    binary_expression: $ => prec.left(2, seq(
      $._value,
      // Two ways to spell modulo, matching Dart Sass (a `%` is the operator
      // unless it's a number's unit): the external `_modulo` token covers the
      // whitespace-separated form (`$a % $b`, `10px % 3`), and the plain `%`
      // covers the glued form after a non-number (`$a%$b`). The percent unit
      // (`50%`) is protected by giving `unit` higher token precedence below.
      //
      // `_unary_minus` also doubles as the subtraction operator here: when it
      // follows a value (`$a -$b`) it is binary subtraction, matching Dart Sass,
      // whereas at the start of an expression (`-$x`) only `unary_expression`
      // applies. The conflict with `unary_expression` is resolved by this rule's
      // higher precedence.
      choice('+', '-', $._unary_minus, '*', '/', $._modulo, '%', '==', '<', '>', '!=', '<=', '>=', 'and', 'or'),
      $._value,
    )),

    // The boolean `not` operator, e.g. `@if not $disabled`.
    unary_not_expression: $ => prec.right(seq('not', $._value)),

    list_value: $ => seq(
      '(',
      // Each comma-separated element may itself be a space-separated list, e.g.
      // `("Quicksand", sans-serif 2.25rem 700 1.2)`.
      sep2(',', repeat1($._value)),
      optional(','),
      ')',
    ),

    // SCSS map, e.g. `(primary: #333, secondary: #666)`. Distinguished from a
    // parenthesized list by the `:` separating each key from its value.
    map_value: $ => seq(
      '(',
      sep1(',', alias($._map_entry, $.map_entry)),
      optional(','),
      ')',
    ),

    _map_entry: $ => seq(
      // The key is restricted to tokens that don't absorb the `:` separator
      // (unlike `plain_value`, whose token greedily includes a trailing colon).
      field('key', choice(
        alias($.identifier, $.plain_value),
        $.string_value,
        $.integer_value,
        $.float_value,
        $.color_value,
        $.variable,
        $.interpolation,
      )),
      ':',
      // A map value may be a space-separated list, e.g. `shadow: 0 1px 2px red`.
      field('value', repeat1($._value)),
    ),

    interpolation: $ => seq('#{', $._value, '}'),

    placeholder: $ => seq('%', $.identifier),

    _concatenated_identifier: $ => choice(
      seq(
        $.identifier,
        repeat1(seq(
          $._concat,
          choice($.interpolation, $.identifier, alias(token.immediate('-'), $.identifier)),
        )),
      ),
      seq(
        $.interpolation,
        repeat(seq(
          $._concat,
          choice($.interpolation, $.identifier, alias(token.immediate('-'), $.identifier)),
        )),
      ),
    ),

    // A `$variable`, optionally namespaced by a module, e.g. `math.$pi` or
    // `-my-mod.$gap`. The namespace is a full CSS identifier (may start with a
    // dash and contain dashes), matching how Dart Sass parses `-ns.$x` as access
    // on the `-ns` namespace rather than a unary minus.
    // Override CSS's `An+B` notation to also allow a minus in the constant term
    // (`4n - 3`), which the base grammar's `\+`-only regex rejects.
    _nth_functional_notation: _ => /[+-]?(\d)*n\s*([+-]\s*\d+)?/,

    // Override CSS's `unit` to give it higher token precedence than the plain
    // `%` modulo operator, so a `%` directly after a number lexes as the percent
    // unit (`50%`) while a `%` elsewhere is modulo.
    unit: _ => token.immediate(prec(1, /[a-zA-Z%]+/)),

    variable: _ => /(-?[a-zA-Z_][a-zA-Z0-9_-]*\.)?\$[a-zA-Z_-][a-zA-Z0-9_-]*/,

    // Override the CSS `plain_value` token so it no longer greedily absorbs a
    // trailing `:`. Without this, an SCSS map key like `a` in `(a: 1)` would be
    // lexed as `a:`, eating the separator. We still permit `:/` so that URLs
    // such as `http://example.com` continue to tokenize as a single value.
    plain_value: _ => token(seq(
      repeat(choice(
        /[-_]/,
        /\/[^\*\s,;!{}()\[\]]/, // Slash not followed by a '*' (which would be a comment)
      )),
      /[a-zA-Z]/,
      repeat(choice(
        /[^/\s,;:$!{}()\[\]]/, // Not a slash, colon, `$`, or delimiter character
        /:\//, // ...but a `:` is allowed when it starts a `://` (URLs)
        /\/[^\*\s,;!{}()\[\]]/, // Slash not followed by a '*' (which would be a comment)
      )),
    )),
  },
});

/**
 * Creates a rule to match one or more of the rules separated by `separator`
 *
 * @param {RuleOrLiteral} separator
 *
 * @param {RuleOrLiteral} rule
 *
 * @return {SeqRule}
 *
 */
function sep1(separator, rule) {
  return seq(rule, repeat(seq(separator, rule)));
}

/**
 * Creates a rule to match two or more of the rules separated by `separator`
 *
 * @param {RuleOrLiteral} separator
 *
 * @param {RuleOrLiteral} rules
 *
 * @return {SeqRule}
 */
function sep2(separator, rules) {
  return seq(rules, repeat1(seq(separator, rules)));
}
