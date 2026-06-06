#include "tree_sitter/parser.h"

#include <wctype.h>

enum TokenType {
    DESCENDANT_OP,
    PSEUDO_CLASS_SELECTOR_COLON,
    ERROR_RECOVERY,
    CONCAT,
    UNARY_MINUS,
    MODULO,
};

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static inline void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

void *tree_sitter_scss_external_scanner_create() { return NULL; }

void tree_sitter_scss_external_scanner_destroy(void *payload) {}

void tree_sitter_scss_external_scanner_reset(void *payload) {}

unsigned tree_sitter_scss_external_scanner_serialize(void *payload, char *buffer) { return 0; }

void tree_sitter_scss_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {}

bool tree_sitter_scss_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    if (valid_symbols[ERROR_RECOVERY]) {
        return false;
    }

    if (valid_symbols[CONCAT]) {
        if (iswalnum(lexer->lookahead) || lexer->lookahead == '#' || lexer->lookahead == '-') {
            lexer->result_symbol = CONCAT;
            if (lexer->lookahead == '#') {
                lexer->mark_end(lexer);
                advance(lexer);
                return lexer->lookahead == '{';
            }
            return true;
        }
    }

    if (iswspace(lexer->lookahead) && valid_symbols[DESCENDANT_OP]) {
        lexer->result_symbol = DESCENDANT_OP;

        skip(lexer);
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
        }
        lexer->mark_end(lexer);

        if (lexer->lookahead == '#' || lexer->lookahead == '.' || lexer->lookahead == '[' || lexer->lookahead == '-' ||
            lexer->lookahead == '*' || lexer->lookahead == '&' || iswalnum(lexer->lookahead)) {
            return true;
        }

        if (lexer->lookahead == ':') {
            advance(lexer);
            if (iswspace(lexer->lookahead)) {
                return false;
            }
            for (;;) {
                if (lexer->lookahead == ';' || lexer->lookahead == '}' || lexer->eof(lexer)) {
                    return false;
                }
                if (lexer->lookahead == '{') {
                    return true;
                }
                advance(lexer);
            }
        }
    }

    if (valid_symbols[PSEUDO_CLASS_SELECTOR_COLON]) {
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
        }
        if (lexer->lookahead == ':') {
            advance(lexer);
            if (lexer->lookahead == ':') {
                return false;
            }
            lexer->mark_end(lexer);
            // A `:` followed only by whitespace and then `{` opens a nested
            // property block (`font: { size: 1px; }`), which is a declaration,
            // not a pseudo class selector.
            while (iswspace(lexer->lookahead)) {
                advance(lexer);
            }
            if (lexer->lookahead == '{') {
                return false;
            }
            // We need a { to be a pseudo class selector, a ; indicates a property.
            // Interpolations (`#{...}`) and strings (`"{"`) can contain braces
            // too, so skip over them to avoid mistaking their `{` for a selector
            // block, e.g. `color: #{$x};` and `content: "{";` are declarations.
            while (lexer->lookahead != ';' && lexer->lookahead != '}' && !lexer->eof(lexer)) {
                if (lexer->lookahead == '#') {
                    advance(lexer);
                    if (lexer->lookahead == '{') {
                        advance(lexer);
                        unsigned depth = 1;
                        while (depth > 0 && !lexer->eof(lexer)) {
                            if (lexer->lookahead == '{') {
                                depth++;
                            } else if (lexer->lookahead == '}') {
                                depth--;
                            }
                            advance(lexer);
                        }
                    }
                    continue;
                }
                if (lexer->lookahead == '"' || lexer->lookahead == '\'') {
                    int32_t quote = lexer->lookahead;
                    advance(lexer);
                    while (lexer->lookahead != quote && !lexer->eof(lexer)) {
                        if (lexer->lookahead == '\\') {
                            advance(lexer);
                        }
                        advance(lexer);
                    }
                    advance(lexer);
                    continue;
                }
                advance(lexer);
                if (lexer->lookahead == '{') {
                    lexer->result_symbol = PSEUDO_CLASS_SELECTOR_COLON;
                    return true;
                }
            }
            return false;
        }
    }

    // Value-position operators distinguished by surrounding whitespace, mirroring
    // Dart Sass. Checked last so the pseudo-class and descendant tokens above keep
    // priority when valid in the same state. The scanner may be invoked at the
    // leading whitespace, so skip it (remembering whether any was present).
    if (valid_symbols[UNARY_MINUS] || valid_symbols[MODULO]) {
        bool had_space = false;
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
            had_space = true;
        }
        // Unary/subtraction minus: a `-` whose operand is a variable (`$`) or a
        // parenthesized value (`(`), optionally separated by whitespace (`- $x`).
        // The grammar then decides: at the start of an expression it is unary
        // negation (`-$x`), after a value it is subtraction (`$a -$b`). A `-`
        // before a digit (`-10px`), identifier (`-webkit-x`, `-fn()`) etc. is
        // left to be lexed normally. The emitted token spans just the `-`.
        if (valid_symbols[UNARY_MINUS] && lexer->lookahead == '-') {
            advance(lexer);
            lexer->mark_end(lexer);
            while (iswspace(lexer->lookahead)) {
                skip(lexer);
            }
            if (lexer->lookahead == '$' || lexer->lookahead == '(') {
                lexer->result_symbol = UNARY_MINUS;
                return true;
            }
            return false;
        }
        // Modulo: a `%` is the operator only when preceded by whitespace
        // (`$a % $b`); a `%` that immediately follows a number is the percentage
        // unit (`50%`), which is lexed normally.
        if (valid_symbols[MODULO] && had_space && lexer->lookahead == '%') {
            advance(lexer);
            lexer->mark_end(lexer);
            lexer->result_symbol = MODULO;
            return true;
        }
        return false;
    }

    return false;
}
