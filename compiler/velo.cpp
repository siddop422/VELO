#include <algorithm>
#include <cctype>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <memory>
#include <random>
#include <sstream>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <vector>

namespace velo {

// ============================================================================
// 1. Diagnostics & Utilities
// ============================================================================

struct Diagnostic {
    std::string severity; // "error" | "warning"
    int line;
    int column;
    std::string message;
    std::string hint;
};

static std::string jsonEscape(const std::string& s) {
    std::ostringstream oss;
    for (unsigned char c : s) {
        switch (c) {
            case '"': oss << "\\\""; break;
            case '\\': oss << "\\\\"; break;
            case '\b': oss << "\\b"; break;
            case '\f': oss << "\\f"; break;
            case '\n': oss << "\\n"; break;
            case '\r': oss << "\\r"; break;
            case '\t': oss << "\\t"; break;
            default:
                if (c < 0x20) {
                    oss << "\\u" << std::hex << std::setw(4) << std::setfill('0') << (int)c << std::dec;
                } else {
                    oss << (char)c;
                }
        }
    }
    return oss.str();
}

static std::string cppStringLiteral(const std::string& s) {
    std::ostringstream oss;
    oss << "std::string(\"";
    for (unsigned char c : s) {
        switch (c) {
            case '"': oss << "\\\""; break;
            case '\\': oss << "\\\\"; break;
            case '\n': oss << "\\n"; break;
            case '\r': oss << "\\r"; break;
            case '\t': oss << "\\t"; break;
            default:
                if (c < 0x20 || c >= 0x7f) {
                    oss << "\\x" << std::hex << std::setw(2) << std::setfill('0') << (int)c << std::dec;
                } else {
                    oss << (char)c;
                }
        }
    }
    oss << "\", " << s.size() << ")";
    return oss.str();
}

// ============================================================================
// 2. Lexer
// ============================================================================

enum class TokenKind {
    Eof,
    Ident,
    IntLit,
    FloatLit,
    StrLit,
    KwFn,
    KwStruct,
    KwTest,
    KwMatch,
    KwLet,
    KwMut,
    KwIf,
    KwElse,
    KwWhile,
    KwFor,
    KwIn,
    KwReturn,
    KwBreak,
    KwContinue,
    KwTrue,
    KwFalse,
    LParen,
    RParen,
    LBrace,
    RBrace,
    LBracket,
    RBracket,
    Comma,
    Colon,
    Semicolon,
    Dot,
    DotDot,
    DotDotEq,
    Arrow,
    FatArrow,
    Assign,
    PlusAssign,
    MinusAssign,
    StarAssign,
    SlashAssign,
    PercentAssign,
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    EqEq,
    BangEq,
    Lt,
    LtEq,
    Gt,
    GtEq,
    AndAnd,
    OrOr,
    Bang,
    Newline
};

static const char* tokenKindName(TokenKind k) {
    switch (k) {
        case TokenKind::Eof: return "EOF";
        case TokenKind::Ident: return "IDENT";
        case TokenKind::IntLit: return "INT";
        case TokenKind::FloatLit: return "FLOAT";
        case TokenKind::StrLit: return "STR";
        case TokenKind::KwFn: return "KW_FN";
        case TokenKind::KwStruct: return "KW_STRUCT";
        case TokenKind::KwTest: return "KW_TEST";
        case TokenKind::KwMatch: return "KW_MATCH";
        case TokenKind::KwLet: return "KW_LET";
        case TokenKind::KwMut: return "KW_MUT";
        case TokenKind::KwIf: return "KW_IF";
        case TokenKind::KwElse: return "KW_ELSE";
        case TokenKind::KwWhile: return "KW_WHILE";
        case TokenKind::KwFor: return "KW_FOR";
        case TokenKind::KwIn: return "KW_IN";
        case TokenKind::KwReturn: return "KW_RETURN";
        case TokenKind::KwBreak: return "KW_BREAK";
        case TokenKind::KwContinue: return "KW_CONTINUE";
        case TokenKind::KwTrue: return "KW_TRUE";
        case TokenKind::KwFalse: return "KW_FALSE";
        case TokenKind::LParen: return "LPAREN";
        case TokenKind::RParen: return "RPAREN";
        case TokenKind::LBrace: return "LBRACE";
        case TokenKind::RBrace: return "RBRACE";
        case TokenKind::LBracket: return "LBRACKET";
        case TokenKind::RBracket: return "RBRACKET";
        case TokenKind::Comma: return "COMMA";
        case TokenKind::Colon: return "COLON";
        case TokenKind::Semicolon: return "SEMICOLON";
        case TokenKind::Dot: return "DOT";
        case TokenKind::DotDot: return "DOTDOT";
        case TokenKind::DotDotEq: return "DOTDOTEQ";
        case TokenKind::Arrow: return "ARROW";
        case TokenKind::FatArrow: return "FAT_ARROW";
        case TokenKind::Assign: return "ASSIGN";
        case TokenKind::PlusAssign: return "PLUS_ASSIGN";
        case TokenKind::MinusAssign: return "MINUS_ASSIGN";
        case TokenKind::StarAssign: return "STAR_ASSIGN";
        case TokenKind::SlashAssign: return "SLASH_ASSIGN";
        case TokenKind::PercentAssign: return "PERCENT_ASSIGN";
        case TokenKind::Plus: return "PLUS";
        case TokenKind::Minus: return "MINUS";
        case TokenKind::Star: return "STAR";
        case TokenKind::Slash: return "SLASH";
        case TokenKind::Percent: return "PERCENT";
        case TokenKind::EqEq: return "EQEQ";
        case TokenKind::BangEq: return "BANGEQ";
        case TokenKind::Lt: return "LT";
        case TokenKind::LtEq: return "LTEQ";
        case TokenKind::Gt: return "GT";
        case TokenKind::GtEq: return "GTEQ";
        case TokenKind::AndAnd: return "ANDAND";
        case TokenKind::OrOr: return "OROR";
        case TokenKind::Bang: return "BANG";
        case TokenKind::Newline: return "NEWLINE";
    }
    return "UNKNOWN";
}

struct Token {
    TokenKind kind;
    std::string lexeme;
    int line;
    int col;
};

class Lexer {
public:
    explicit Lexer(const std::string& src) : src_(src) {}

    std::vector<Token> tokenize(std::vector<Diagnostic>& diags) {
        std::vector<Token> tokens;
        while (!atEnd()) {
            char c = peek();
            if (c == ' ' || c == '\t' || c == '\r') {
                advance();
                continue;
            }
            if (c == '\n') {
                tokens.push_back({TokenKind::Newline, "\\n", line_, col_});
                advance();
                continue;
            }
            if (c == '/' && peekNext() == '/') {
                while (!atEnd() && peek() != '\n') advance();
                continue;
            }
            if (c == '/' && peekNext() == '*') {
                int startLine = line_, startCol = col_;
                advance();
                advance();
                bool closed = false;
                while (!atEnd()) {
                    if (peek() == '*' && peekNext() == '/') {
                        advance();
                        advance();
                        closed = true;
                        break;
                    }
                    advance();
                }
                if (!closed) {
                    diags.push_back({"error", startLine, startCol, "Unterminated block comment", "Add closing '*/'"});
                }
                continue;
            }

            int tokLine = line_, tokCol = col_;

            if (isAlpha(c)) {
                std::string word;
                while (!atEnd() && isAlphaNum(peek())) {
                    word += advance();
                }
                TokenKind kind = TokenKind::Ident;
                if (word == "fn") kind = TokenKind::KwFn;
                else if (word == "struct") kind = TokenKind::KwStruct;
                else if (word == "test") kind = TokenKind::KwTest;
                else if (word == "match") kind = TokenKind::KwMatch;
                else if (word == "let") kind = TokenKind::KwLet;
                else if (word == "mut") kind = TokenKind::KwMut;
                else if (word == "if") kind = TokenKind::KwIf;
                else if (word == "else") kind = TokenKind::KwElse;
                else if (word == "while") kind = TokenKind::KwWhile;
                else if (word == "for") kind = TokenKind::KwFor;
                else if (word == "in") kind = TokenKind::KwIn;
                else if (word == "return") kind = TokenKind::KwReturn;
                else if (word == "break") kind = TokenKind::KwBreak;
                else if (word == "continue") kind = TokenKind::KwContinue;
                else if (word == "true") kind = TokenKind::KwTrue;
                else if (word == "false") kind = TokenKind::KwFalse;
                tokens.push_back({kind, word, tokLine, tokCol});
                continue;
            }

            if (isDigit(c)) {
                std::string num;
                bool isFloat = false;
                while (!atEnd() && (isDigit(peek()) || peek() == '_')) {
                    char d = advance();
                    if (d != '_') num += d;
                }
                if (!atEnd() && peek() == '.' && peekNext() != '.' && isDigit(peekNext())) {
                    isFloat = true;
                    num += advance();
                    while (!atEnd() && (isDigit(peek()) || peek() == '_')) {
                        char d = advance();
                        if (d != '_') num += d;
                    }
                }
                tokens.push_back({isFloat ? TokenKind::FloatLit : TokenKind::IntLit, num, tokLine, tokCol});
                continue;
            }

            if (c == '"') {
                advance();
                std::string val;
                bool closed = false;
                while (!atEnd()) {
                    char ch = advance();
                    if (ch == '"') {
                        closed = true;
                        break;
                    }
                    if (ch == '\\') {
                        if (atEnd()) break;
                        char esc = advance();
                        switch (esc) {
                            case 'n': val += '\n'; break;
                            case 't': val += '\t'; break;
                            case 'r': val += '\r'; break;
                            case '\\': val += '\\'; break;
                            case '"': val += '"'; break;
                            default: val += esc; break;
                        }
                    } else {
                        val += ch;
                    }
                }
                if (!closed) {
                    diags.push_back({"error", tokLine, tokCol, "Unterminated string literal", "Add a closing '\"' quote"});
                }
                tokens.push_back({TokenKind::StrLit, val, tokLine, tokCol});
                continue;
            }

            advance();
            switch (c) {
                case '(': tokens.push_back({TokenKind::LParen, "(", tokLine, tokCol}); break;
                case ')': tokens.push_back({TokenKind::RParen, ")", tokLine, tokCol}); break;
                case '{': tokens.push_back({TokenKind::LBrace, "{", tokLine, tokCol}); break;
                case '}': tokens.push_back({TokenKind::RBrace, "}", tokLine, tokCol}); break;
                case '[': tokens.push_back({TokenKind::LBracket, "[", tokLine, tokCol}); break;
                case ']': tokens.push_back({TokenKind::RBracket, "]", tokLine, tokCol}); break;
                case ',': tokens.push_back({TokenKind::Comma, ",", tokLine, tokCol}); break;
                case ':': tokens.push_back({TokenKind::Colon, ":", tokLine, tokCol}); break;
                case ';': tokens.push_back({TokenKind::Semicolon, ";", tokLine, tokCol}); break;
                case '%':
                    if (match('=')) tokens.push_back({TokenKind::PercentAssign, "%=", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Percent, "%", tokLine, tokCol});
                    break;
                case '.':
                    if (match('.')) {
                        if (match('=')) tokens.push_back({TokenKind::DotDotEq, "..=", tokLine, tokCol});
                        else tokens.push_back({TokenKind::DotDot, "..", tokLine, tokCol});
                    } else {
                        tokens.push_back({TokenKind::Dot, ".", tokLine, tokCol});
                    }
                    break;
                case '+':
                    if (match('=')) tokens.push_back({TokenKind::PlusAssign, "+=", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Plus, "+", tokLine, tokCol});
                    break;
                case '-':
                    if (match('>')) tokens.push_back({TokenKind::Arrow, "->", tokLine, tokCol});
                    else if (match('=')) tokens.push_back({TokenKind::MinusAssign, "-=", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Minus, "-", tokLine, tokCol});
                    break;
                case '*':
                    if (match('=')) tokens.push_back({TokenKind::StarAssign, "*=", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Star, "*", tokLine, tokCol});
                    break;
                case '/':
                    if (match('=')) tokens.push_back({TokenKind::SlashAssign, "/=", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Slash, "/", tokLine, tokCol});
                    break;
                case '=':
                    if (match('=')) tokens.push_back({TokenKind::EqEq, "==", tokLine, tokCol});
                    else if (match('>')) tokens.push_back({TokenKind::FatArrow, "=>", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Assign, "=", tokLine, tokCol});
                    break;
                case '!':
                    if (match('=')) tokens.push_back({TokenKind::BangEq, "!=", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Bang, "!", tokLine, tokCol});
                    break;
                case '<':
                    if (match('=')) tokens.push_back({TokenKind::LtEq, "<=", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Lt, "<", tokLine, tokCol});
                    break;
                case '>':
                    if (match('=')) tokens.push_back({TokenKind::GtEq, ">=", tokLine, tokCol});
                    else tokens.push_back({TokenKind::Gt, ">", tokLine, tokCol});
                    break;
                case '&':
                    if (match('&')) tokens.push_back({TokenKind::AndAnd, "&&", tokLine, tokCol});
                    else diags.push_back({"error", tokLine, tokCol, "Unexpected character '&'", "Did you mean '&&'?"});
                    break;
                case '|':
                    if (match('|')) tokens.push_back({TokenKind::OrOr, "||", tokLine, tokCol});
                    else diags.push_back({"error", tokLine, tokCol, "Unexpected character '|'", "Did you mean '||'?"});
                    break;
                default:
                    diags.push_back({"error", tokLine, tokCol, std::string("Unexpected character '") + c + "'", ""});
                    break;
            }
        }
        tokens.push_back({TokenKind::Eof, "", line_, col_});
        return tokens;
    }

private:
    std::string src_;
    size_t pos_ = 0;
    int line_ = 1;
    int col_ = 1;

    bool atEnd() const { return pos_ >= src_.size(); }
    char peek() const { return atEnd() ? '\0' : src_[pos_]; }
    char peekNext() const { return (pos_ + 1 >= src_.size()) ? '\0' : src_[pos_ + 1]; }
    char advance() {
        char c = src_[pos_++];
        if (c == '\n') { line_++; col_ = 1; }
        else { col_++; }
        return c;
    }
    bool match(char expected) {
        if (atEnd() || src_[pos_] != expected) return false;
        advance();
        return true;
    }
    static bool isAlpha(char c) { return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_'; }
    static bool isDigit(char c) { return c >= '0' && c <= '9'; }
    static bool isAlphaNum(char c) { return isAlpha(c) || isDigit(c); }
};

// ============================================================================
// 3. Type System & AST
// ============================================================================

enum class BaseType { Void, I64, F64, Bool, Str, Array, Struct, Unknown };

struct Type {
    BaseType kind = BaseType::Unknown;
    std::string structName;
    std::shared_ptr<Type> elemType;

    static Type makeVoid() { return {BaseType::Void, "", nullptr}; }
    static Type makeI64() { return {BaseType::I64, "", nullptr}; }
    static Type makeF64() { return {BaseType::F64, "", nullptr}; }
    static Type makeBool() { return {BaseType::Bool, "", nullptr}; }
    static Type makeStr() { return {BaseType::Str, "", nullptr}; }
    static Type makeArray(Type elem) { return {BaseType::Array, "", std::make_shared<Type>(std::move(elem))}; }
    static Type makeStruct(std::string name) { return {BaseType::Struct, std::move(name), nullptr}; }

    bool equals(const Type& other) const {
        if (kind != other.kind) return false;
        if (kind == BaseType::Struct) return structName == other.structName;
        if (kind == BaseType::Array) {
            if (!elemType || !other.elemType) return false;
            return elemType->equals(*other.elemType);
        }
        return true;
    }

    std::string toString() const {
        switch (kind) {
            case BaseType::Void: return "void";
            case BaseType::I64: return "i64";
            case BaseType::F64: return "f64";
            case BaseType::Bool: return "bool";
            case BaseType::Str: return "str";
            case BaseType::Array: return "[" + (elemType ? elemType->toString() : "?") + "]";
            case BaseType::Struct: return structName;
            case BaseType::Unknown: return "unknown";
        }
        return "unknown";
    }

    std::string toCpp() const {
        switch (kind) {
            case BaseType::Void: return "void";
            case BaseType::I64: return "int64_t";
            case BaseType::F64: return "double";
            case BaseType::Bool: return "bool";
            case BaseType::Str: return "std::string";
            case BaseType::Array: return "std::vector<" + elemType->toCpp() + ">";
            case BaseType::Struct: return "vl_" + structName;
            case BaseType::Unknown: return "void";
        }
        return "void";
    }
};

struct Expr {
    int line = 0;
    int col = 0;
    Type inferredType;
    virtual ~Expr() = default;
};
using ExprPtr = std::shared_ptr<Expr>;

struct IntExpr : Expr { int64_t value; };
struct FloatExpr : Expr { double value; };
struct BoolExpr : Expr { bool value; };
struct StrExpr : Expr { std::string value; };
struct VarExpr : Expr { std::string name; };

struct UnaryExpr : Expr {
    std::string op;
    ExprPtr operand;
};

struct BinaryExpr : Expr {
    std::string op;
    ExprPtr left;
    ExprPtr right;
};

struct CallExpr : Expr {
    std::string callee;
    std::vector<ExprPtr> args;
};

struct ArrayLitExpr : Expr {
    std::vector<ExprPtr> elements;
};

struct IndexExpr : Expr {
    ExprPtr target;
    ExprPtr index;
};

struct FieldExpr : Expr {
    ExprPtr target;
    std::string field;
};

struct StructLitField {
    std::string name;
    ExprPtr value;
    int line;
    int col;
};

struct StructLitExpr : Expr {
    std::string structName;
    std::vector<StructLitField> fields;
};

struct Stmt {
    int line = 0;
    int col = 0;
    virtual ~Stmt() = default;
};
using StmtPtr = std::shared_ptr<Stmt>;

struct BlockStmt : Stmt {
    std::vector<StmtPtr> stmts;
};

struct VarDeclStmt : Stmt {
    std::string name;
    bool isMut = false;
    bool hasTypeAnnot = false;
    Type typeAnnot;
    ExprPtr init;
    bool isGlobal = false;
};

struct AssignStmt : Stmt {
    ExprPtr target;
    std::string op;
    ExprPtr value;
};

struct ExprStmt : Stmt {
    ExprPtr expr;
};

struct IfStmt : Stmt {
    ExprPtr cond;
    std::shared_ptr<BlockStmt> thenBranch;
    StmtPtr elseBranch;
};

struct WhileStmt : Stmt {
    ExprPtr cond;
    std::shared_ptr<BlockStmt> body;
};

struct ForRangeStmt : Stmt {
    std::string varName;
    ExprPtr start;
    ExprPtr end;
    bool inclusive = false;
    std::shared_ptr<BlockStmt> body;
};

struct ForInStmt : Stmt {
    std::string varName;
    ExprPtr iterable;
    Type elemType;
    std::shared_ptr<BlockStmt> body;
};

struct ReturnStmt : Stmt {
    ExprPtr value;
};

struct BreakStmt : Stmt {};
struct ContinueStmt : Stmt {};

struct MatchArm {
    std::vector<ExprPtr> patterns;
    bool isDefault = false;
    std::shared_ptr<BlockStmt> body;
    int line = 0;
    int col = 0;
};

struct MatchStmt : Stmt {
    ExprPtr target;
    std::vector<MatchArm> arms;
};

struct Param {
    std::string name;
    bool isMut = false;
    Type type;
    int line = 0;
    int col = 0;
};

struct FnDecl {
    std::string name;
    std::vector<Param> params;
    Type returnType = Type::makeVoid();
    std::shared_ptr<BlockStmt> body;
    int line = 0;
    int col = 0;
};

struct TestDecl {
    std::string name;
    std::shared_ptr<BlockStmt> body;
    int line = 0;
    int col = 0;
};

struct StructFieldDecl {
    std::string name;
    Type type;
    int line = 0;
    int col = 0;
};

struct StructDecl {
    std::string name;
    std::vector<StructFieldDecl> fields;
    int line = 0;
    int col = 0;
};

struct Program {
    std::vector<StructDecl> structs;
    std::vector<std::shared_ptr<VarDeclStmt>> globals;
    std::vector<FnDecl> functions;
    std::vector<TestDecl> tests;
    std::vector<StmtPtr> topStmts;
    bool isGame = false;
};

// ============================================================================
// 4. Parser
// ============================================================================

class ParseError : public std::runtime_error {
public:
    int line, col;
    std::string hint;
    ParseError(int l, int c, const std::string& msg, std::string h = "")
        : std::runtime_error(msg), line(l), col(c), hint(std::move(h)) {}
};

class Parser {
public:
    explicit Parser(const std::vector<Token>& tokens) : tokens_(tokens) {}

    Program parse(std::vector<Diagnostic>& diags) {
        Program prog;
        while (!atEnd()) {
            skipSeparators();
            if (atEnd()) break;
            try {
                if (check(TokenKind::KwStruct)) {
                    prog.structs.push_back(parseStruct());
                } else if (check(TokenKind::KwFn)) {
                    prog.functions.push_back(parseFn());
                } else if (check(TokenKind::KwTest)) {
                    prog.tests.push_back(parseTest());
                } else if (check(TokenKind::KwLet) || check(TokenKind::KwMut)) {
                    auto stmt = parseVarDecl();
                    stmt->isGlobal = true;
                    prog.globals.push_back(stmt);
                } else {
                    prog.topStmts.push_back(parseStmt());
                }
            } catch (const ParseError& e) {
                diags.push_back({"error", e.line, e.col, e.what(), e.hint});
                synchronize();
                if (check(TokenKind::RBrace)) advance();
            }
        }
        return prog;
    }

private:
    const std::vector<Token>& tokens_;
    size_t pos_ = 0;

    const Token& peek(size_t offset = 0) const {
        if (pos_ + offset >= tokens_.size()) return tokens_.back();
        return tokens_[pos_ + offset];
    }
    bool atEnd() const { return peek().kind == TokenKind::Eof; }
    bool check(TokenKind k) const { return peek().kind == k; }
    const Token& advance() {
        const Token& t = peek();
        if (!atEnd()) pos_++;
        return t;
    }
    bool match(TokenKind k) {
        if (check(k)) { advance(); return true; }
        return false;
    }
    void skipNewlines() {
        while (check(TokenKind::Newline)) advance();
    }
    void skipSeparators() {
        while (check(TokenKind::Newline) || check(TokenKind::Semicolon)) advance();
    }
    const Token& expect(TokenKind k, const std::string& msg, const std::string& hint = "") {
        if (check(k)) return advance();
        throw ParseError(peek().line, peek().col, msg + " (got '" + peek().lexeme + "')", hint);
    }

    void synchronize() {
        while (!atEnd()) {
            if (check(TokenKind::Newline) || check(TokenKind::Semicolon)) {
                advance();
                return;
            }
            if (check(TokenKind::RBrace) || check(TokenKind::KwFn) || check(TokenKind::KwStruct)) {
                return;
            }
            advance();
        }
    }

    Type parseType() {
        if (match(TokenKind::LBracket)) {
            Type inner = parseType();
            expect(TokenKind::RBracket, "Expected ']' after array element type");
            return Type::makeArray(std::move(inner));
        }
        const Token& tok = expect(TokenKind::Ident, "Expected type name", "Valid types: i64, f64, bool, str, [T], or struct name");
        if (tok.lexeme == "i64") return Type::makeI64();
        if (tok.lexeme == "f64") return Type::makeF64();
        if (tok.lexeme == "bool") return Type::makeBool();
        if (tok.lexeme == "str") return Type::makeStr();
        if (tok.lexeme == "void") return Type::makeVoid();
        return Type::makeStruct(tok.lexeme);
    }

    StructDecl parseStruct() {
        const Token& kw = expect(TokenKind::KwStruct, "Expected 'struct'");
        const Token& nameTok = expect(TokenKind::Ident, "Expected struct name");
        skipNewlines();
        expect(TokenKind::LBrace, "Expected '{' after struct name");
        StructDecl sd;
        sd.name = nameTok.lexeme;
        sd.line = kw.line;
        sd.col = kw.col;
        while (!atEnd()) {
            skipSeparators();
            if (check(TokenKind::RBrace)) break;
            const Token& fName = expect(TokenKind::Ident, "Expected field name");
            expect(TokenKind::Colon, "Expected ':' after field name");
            Type fType = parseType();
            sd.fields.push_back({fName.lexeme, std::move(fType), fName.line, fName.col});
            if (check(TokenKind::Comma)) advance();
        }
        expect(TokenKind::RBrace, "Expected '}' at end of struct");
        return sd;
    }

    FnDecl parseFn() {
        const Token& kw = expect(TokenKind::KwFn, "Expected 'fn'");
        const Token& nameTok = expect(TokenKind::Ident, "Expected function name");
        expect(TokenKind::LParen, "Expected '(' after function name");
        FnDecl fn;
        fn.name = nameTok.lexeme;
        fn.line = kw.line;
        fn.col = kw.col;

        skipNewlines();
        while (!check(TokenKind::RParen) && !atEnd()) {
            bool isMut = match(TokenKind::KwMut);
            const Token& pName = expect(TokenKind::Ident, "Expected parameter name");
            expect(TokenKind::Colon, "Expected ':' and type for parameter '" + pName.lexeme + "'");
            Type pType = parseType();
            fn.params.push_back({pName.lexeme, isMut, std::move(pType), pName.line, pName.col});
            skipNewlines();
            if (!match(TokenKind::Comma)) break;
            skipNewlines();
        }
        expect(TokenKind::RParen, "Expected ')' after parameters");
        if (match(TokenKind::Arrow)) {
            fn.returnType = parseType();
        }
        skipNewlines();
        fn.body = parseBlock();
        return fn;
    }

    TestDecl parseTest() {
        const Token& kw = expect(TokenKind::KwTest, "Expected 'test'");
        const Token& nameTok = expect(TokenKind::StrLit, "Expected test name string",
                                      "Example: test \"addition works\" { assert_eq(1 + 1, 2) }");
        skipNewlines();
        TestDecl td;
        td.name = nameTok.lexeme;
        td.line = kw.line;
        td.col = kw.col;
        td.body = parseBlock();
        return td;
    }

    std::shared_ptr<BlockStmt> parseBlock() {
        const Token& lb = expect(TokenKind::LBrace, "Expected '{'");
        auto blk = std::make_shared<BlockStmt>();
        blk->line = lb.line;
        blk->col = lb.col;
        while (!atEnd()) {
            skipSeparators();
            if (check(TokenKind::RBrace)) break;
            blk->stmts.push_back(parseStmt());
        }
        expect(TokenKind::RBrace, "Expected '}'");
        return blk;
    }

    std::shared_ptr<VarDeclStmt> parseVarDecl() {
        bool isMut = check(TokenKind::KwMut);
        const Token& kw = advance();
        if (!isMut && match(TokenKind::KwMut)) isMut = true;
        const Token& nameTok = expect(TokenKind::Ident, "Expected variable name");
        auto decl = std::make_shared<VarDeclStmt>();
        decl->line = kw.line;
        decl->col = kw.col;
        decl->name = nameTok.lexeme;
        decl->isMut = isMut;
        if (match(TokenKind::Colon)) {
            decl->hasTypeAnnot = true;
            decl->typeAnnot = parseType();
        }
        expect(TokenKind::Assign, "Expected '=' in variable declaration", "Example: let x = 10 or mut count = 0");
        decl->init = parseExpr();
        return decl;
    }

    StmtPtr parseStmt() {
        if (check(TokenKind::KwLet) || check(TokenKind::KwMut)) {
            return parseVarDecl();
        }
        if (check(TokenKind::KwIf)) return parseIf();
        if (check(TokenKind::KwMatch)) return parseMatch();
        if (check(TokenKind::KwWhile)) {
            const Token& kw = advance();
            auto ws = std::make_shared<WhileStmt>();
            ws->line = kw.line;
            ws->col = kw.col;
            ws->cond = parseExpr(false);
            skipNewlines();
            ws->body = parseBlock();
            return ws;
        }
        if (check(TokenKind::KwFor)) {
            const Token& kw = advance();
            const Token& varTok = expect(TokenKind::Ident, "Expected loop variable name");
            expect(TokenKind::KwIn, "Expected 'in' after loop variable", "Example: for i in 0..10 { ... } or for item in arr { ... }");
            ExprPtr firstExpr = parseExpr(false);
            if (check(TokenKind::DotDot) || check(TokenKind::DotDotEq)) {
                bool inclusive = match(TokenKind::DotDotEq);
                if (!inclusive) advance(); // DotDot
                ExprPtr end = parseExpr(false);
                skipNewlines();
                auto fs = std::make_shared<ForRangeStmt>();
                fs->line = kw.line;
                fs->col = kw.col;
                fs->varName = varTok.lexeme;
                fs->start = std::move(firstExpr);
                fs->end = std::move(end);
                fs->inclusive = inclusive;
                fs->body = parseBlock();
                return fs;
            }
            skipNewlines();
            auto fi = std::make_shared<ForInStmt>();
            fi->line = kw.line;
            fi->col = kw.col;
            fi->varName = varTok.lexeme;
            fi->iterable = std::move(firstExpr);
            fi->body = parseBlock();
            return fi;
        }
        if (check(TokenKind::KwReturn)) {
            const Token& kw = advance();
            auto rs = std::make_shared<ReturnStmt>();
            rs->line = kw.line;
            rs->col = kw.col;
            if (!check(TokenKind::Newline) && !check(TokenKind::Semicolon) && !check(TokenKind::RBrace) && !atEnd()) {
                rs->value = parseExpr();
            }
            return rs;
        }
        if (check(TokenKind::KwBreak)) {
            const Token& kw = advance();
            auto bs = std::make_shared<BreakStmt>();
            bs->line = kw.line;
            bs->col = kw.col;
            return bs;
        }
        if (check(TokenKind::KwContinue)) {
            const Token& kw = advance();
            auto cs = std::make_shared<ContinueStmt>();
            cs->line = kw.line;
            cs->col = kw.col;
            return cs;
        }

        ExprPtr lhs = parseExpr();
        if (check(TokenKind::Assign) || check(TokenKind::PlusAssign) || check(TokenKind::MinusAssign) ||
            check(TokenKind::StarAssign) || check(TokenKind::SlashAssign) || check(TokenKind::PercentAssign)) {
            const Token& opTok = advance();
            auto as = std::make_shared<AssignStmt>();
            as->line = opTok.line;
            as->col = opTok.col;
            as->target = std::move(lhs);
            as->op = opTok.lexeme;
            as->value = parseExpr();
            return as;
        }
        auto es = std::make_shared<ExprStmt>();
        es->line = lhs->line;
        es->col = lhs->col;
        es->expr = std::move(lhs);
        return es;
    }

    StmtPtr parseIf() {
        const Token& kw = expect(TokenKind::KwIf, "Expected 'if'");
        auto ifs = std::make_shared<IfStmt>();
        ifs->line = kw.line;
        ifs->col = kw.col;
        ifs->cond = parseExpr(false);
        skipNewlines();
        ifs->thenBranch = parseBlock();
        skipNewlines();
        if (match(TokenKind::KwElse)) {
            skipNewlines();
            if (check(TokenKind::KwIf)) ifs->elseBranch = parseIf();
            else ifs->elseBranch = parseBlock();
        }
        return ifs;
    }

    StmtPtr parseMatch() {
        const Token& kw = expect(TokenKind::KwMatch, "Expected 'match'");
        auto ms = std::make_shared<MatchStmt>();
        ms->line = kw.line;
        ms->col = kw.col;
        ms->target = parseExpr(false);
        skipNewlines();
        expect(TokenKind::LBrace, "Expected '{' after match expression");
        while (!atEnd()) {
            skipSeparators();
            if (check(TokenKind::RBrace)) break;
            MatchArm arm;
            arm.line = peek().line;
            arm.col = peek().col;
            if (match(TokenKind::KwElse) || (check(TokenKind::Ident) && peek().lexeme == "_")) {
                if (peek().kind == TokenKind::Ident && peek().lexeme == "_") advance();
                arm.isDefault = true;
            } else {
                arm.patterns.push_back(parseExpr(false));
                while (match(TokenKind::Comma)) {
                    skipNewlines();
                    arm.patterns.push_back(parseExpr(false));
                }
            }
            expect(TokenKind::FatArrow, "Expected '=>' after match arm pattern", "Example: 1 => { println(\"one\") }");
            skipNewlines();
            if (check(TokenKind::LBrace)) {
                arm.body = parseBlock();
            } else {
                auto blk = std::make_shared<BlockStmt>();
                StmtPtr single = parseStmt();
                blk->line = single->line;
                blk->col = single->col;
                blk->stmts.push_back(std::move(single));
                arm.body = std::move(blk);
            }
            ms->arms.push_back(std::move(arm));
            if (check(TokenKind::Comma)) advance();
        }
        expect(TokenKind::RBrace, "Expected '}' at end of match block");
        return ms;
    }

    ExprPtr parseExpr(bool allowStructLit = true) { return parseOr(allowStructLit); }

    ExprPtr parseOr(bool allowStructLit) {
        ExprPtr left = parseAnd(allowStructLit);
        while (match(TokenKind::OrOr)) {
            const Token& op = tokens_[pos_ - 1];
            auto bin = std::make_shared<BinaryExpr>();
            bin->line = op.line; bin->col = op.col; bin->op = "||";
            bin->left = std::move(left);
            bin->right = parseAnd(allowStructLit);
            left = std::move(bin);
        }
        return left;
    }

    ExprPtr parseAnd(bool allowStructLit) {
        ExprPtr left = parseEq(allowStructLit);
        while (match(TokenKind::AndAnd)) {
            const Token& op = tokens_[pos_ - 1];
            auto bin = std::make_shared<BinaryExpr>();
            bin->line = op.line; bin->col = op.col; bin->op = "&&";
            bin->left = std::move(left);
            bin->right = parseEq(allowStructLit);
            left = std::move(bin);
        }
        return left;
    }

    ExprPtr parseEq(bool allowStructLit) {
        ExprPtr left = parseCmp(allowStructLit);
        while (check(TokenKind::EqEq) || check(TokenKind::BangEq)) {
            const Token& op = advance();
            auto bin = std::make_shared<BinaryExpr>();
            bin->line = op.line; bin->col = op.col; bin->op = op.lexeme;
            bin->left = std::move(left);
            bin->right = parseCmp(allowStructLit);
            left = std::move(bin);
        }
        return left;
    }

    ExprPtr parseCmp(bool allowStructLit) {
        ExprPtr left = parseAdd(allowStructLit);
        while (check(TokenKind::Lt) || check(TokenKind::LtEq) || check(TokenKind::Gt) || check(TokenKind::GtEq)) {
            const Token& op = advance();
            auto bin = std::make_shared<BinaryExpr>();
            bin->line = op.line; bin->col = op.col; bin->op = op.lexeme;
            bin->left = std::move(left);
            bin->right = parseAdd(allowStructLit);
            left = std::move(bin);
        }
        return left;
    }

    ExprPtr parseAdd(bool allowStructLit) {
        ExprPtr left = parseMul(allowStructLit);
        while (check(TokenKind::Plus) || check(TokenKind::Minus)) {
            const Token& op = advance();
            auto bin = std::make_shared<BinaryExpr>();
            bin->line = op.line; bin->col = op.col; bin->op = op.lexeme;
            bin->left = std::move(left);
            bin->right = parseMul(allowStructLit);
            left = std::move(bin);
        }
        return left;
    }

    ExprPtr parseMul(bool allowStructLit) {
        ExprPtr left = parseUnary(allowStructLit);
        while (check(TokenKind::Star) || check(TokenKind::Slash) || check(TokenKind::Percent)) {
            const Token& op = advance();
            auto bin = std::make_shared<BinaryExpr>();
            bin->line = op.line; bin->col = op.col; bin->op = op.lexeme;
            bin->left = std::move(left);
            bin->right = parseUnary(allowStructLit);
            left = std::move(bin);
        }
        return left;
    }

    ExprPtr parseUnary(bool allowStructLit) {
        if (check(TokenKind::Minus) || check(TokenKind::Bang)) {
            const Token& op = advance();
            auto u = std::make_shared<UnaryExpr>();
            u->line = op.line; u->col = op.col; u->op = op.lexeme;
            u->operand = parseUnary(allowStructLit);
            return u;
        }
        return parsePostfix(allowStructLit);
    }

    ExprPtr parsePostfix(bool allowStructLit) {
        ExprPtr expr = parsePrimary(allowStructLit);
        while (true) {
            if (match(TokenKind::LBracket)) {
                const Token& lb = tokens_[pos_ - 1];
                ExprPtr idx = parseExpr(true);
                expect(TokenKind::RBracket, "Expected ']' after index");
                auto ie = std::make_shared<IndexExpr>();
                ie->line = lb.line; ie->col = lb.col;
                ie->target = std::move(expr);
                ie->index = std::move(idx);
                expr = std::move(ie);
            } else if (match(TokenKind::Dot)) {
                const Token& f = expect(TokenKind::Ident, "Expected field name after '.'");
                auto fe = std::make_shared<FieldExpr>();
                fe->line = f.line; fe->col = f.col;
                fe->target = std::move(expr);
                fe->field = f.lexeme;
                expr = std::move(fe);
            } else {
                break;
            }
        }
        return expr;
    }

    ExprPtr parsePrimary(bool allowStructLit) {
        const Token& tok = peek();
        if (match(TokenKind::IntLit)) {
            auto e = std::make_shared<IntExpr>();
            e->line = tok.line; e->col = tok.col;
            try { e->value = std::stoll(tok.lexeme); }
            catch (...) { throw ParseError(tok.line, tok.col, "Integer literal out of 64-bit range"); }
            return e;
        }
        if (match(TokenKind::FloatLit)) {
            auto e = std::make_shared<FloatExpr>();
            e->line = tok.line; e->col = tok.col;
            e->value = std::stod(tok.lexeme);
            return e;
        }
        if (match(TokenKind::KwTrue)) {
            auto e = std::make_shared<BoolExpr>();
            e->line = tok.line; e->col = tok.col; e->value = true;
            return e;
        }
        if (match(TokenKind::KwFalse)) {
            auto e = std::make_shared<BoolExpr>();
            e->line = tok.line; e->col = tok.col; e->value = false;
            return e;
        }
        if (match(TokenKind::StrLit)) {
            auto e = std::make_shared<StrExpr>();
            e->line = tok.line; e->col = tok.col; e->value = tok.lexeme;
            return e;
        }
        if (match(TokenKind::LParen)) {
            ExprPtr inner = parseExpr(true);
            expect(TokenKind::RParen, "Expected ')'");
            return inner;
        }
        if (match(TokenKind::LBracket)) {
            auto arr = std::make_shared<ArrayLitExpr>();
            arr->line = tok.line; arr->col = tok.col;
            skipNewlines();
            while (!check(TokenKind::RBracket) && !atEnd()) {
                arr->elements.push_back(parseExpr(true));
                skipNewlines();
                if (!match(TokenKind::Comma)) break;
                skipNewlines();
            }
            expect(TokenKind::RBracket, "Expected ']' at end of array literal");
            return arr;
        }
        if (match(TokenKind::Ident)) {
            if (match(TokenKind::LParen)) {
                auto call = std::make_shared<CallExpr>();
                call->line = tok.line; call->col = tok.col;
                call->callee = tok.lexeme;
                skipNewlines();
                while (!check(TokenKind::RParen) && !atEnd()) {
                    call->args.push_back(parseExpr(true));
                    skipNewlines();
                    if (!match(TokenKind::Comma)) break;
                    skipNewlines();
                }
                expect(TokenKind::RParen, "Expected ')' after call arguments");
                return call;
            }
            if (allowStructLit && check(TokenKind::LBrace)) {
                advance();
                auto sl = std::make_shared<StructLitExpr>();
                sl->line = tok.line; sl->col = tok.col;
                sl->structName = tok.lexeme;
                skipNewlines();
                while (!check(TokenKind::RBrace) && !atEnd()) {
                    const Token& fname = expect(TokenKind::Ident, "Expected field name in struct literal");
                    expect(TokenKind::Colon, "Expected ':' after field name");
                    ExprPtr fval = parseExpr(true);
                    sl->fields.push_back({fname.lexeme, std::move(fval), fname.line, fname.col});
                    skipNewlines();
                    if (!match(TokenKind::Comma)) break;
                    skipNewlines();
                }
                expect(TokenKind::RBrace, "Expected '}' at end of struct literal");
                return sl;
            }
            auto v = std::make_shared<VarExpr>();
            v->line = tok.line; v->col = tok.col;
            v->name = tok.lexeme;
            return v;
        }
        throw ParseError(tok.line, tok.col, "Unexpected token '" + tok.lexeme + "' in expression");
    }
};

// ============================================================================
// 5. Semantic Analyzer, Type Checker & Constant Folder
// ============================================================================

struct VarSymbol {
    Type type;
    bool isMut;
};

class TypeChecker {
public:
    int constantsFolded = 0;

    void check(Program& prog, std::vector<Diagnostic>& diags) {
        diags_ = &diags;

        for (auto& s : prog.structs) {
            if (structs_.count(s.name)) {
                error(s.line, s.col, "Duplicate struct definition '" + s.name + "'");
                continue;
            }
            structs_[s.name] = &s;
        }
        for (auto& s : prog.structs) {
            for (auto& f : s.fields) {
                validateType(f.type, f.line, f.col);
            }
        }

        // Check global bindings first
        for (auto& g : prog.globals) {
            if (globals_.count(g->name)) {
                error(g->line, g->col, "Duplicate global variable '" + g->name + "'");
                continue;
            }
            Type initType = checkExpr(g->init);
            if (g->hasTypeAnnot) {
                validateType(g->typeAnnot, g->line, g->col);
                if (auto al = std::dynamic_pointer_cast<ArrayLitExpr>(g->init)) {
                    if (al->elements.empty() && g->typeAnnot.kind == BaseType::Array) {
                        g->init->inferredType = g->typeAnnot;
                        initType = g->typeAnnot;
                    }
                }
                if (initType.kind != BaseType::Unknown && !g->typeAnnot.equals(initType)) {
                    error(g->line, g->col,
                          "Type mismatch for global '" + g->name + "': expected " + g->typeAnnot.toString() + ", got " + initType.toString());
                }
                globals_[g->name] = {g->typeAnnot, g->isMut};
            } else {
                if (initType.kind == BaseType::Unknown) {
                    error(g->line, g->col, "Cannot infer type for global '" + g->name + "'", "Add an explicit type like ': [i64]'");
                }
                globals_[g->name] = {initType, g->isMut};
            }
        }

        for (auto& fn : prog.functions) {
            if (functions_.count(fn.name)) {
                error(fn.line, fn.col, "Duplicate function definition '" + fn.name + "'");
                continue;
            }
            for (auto& p : fn.params) validateType(p.type, p.line, p.col);
            validateType(fn.returnType, fn.line, fn.col);
            functions_[fn.name] = &fn;
        }

        bool hasUpdate = functions_.count("update") > 0;
        bool hasDraw = functions_.count("draw") > 0;
        prog.isGame = hasUpdate || hasDraw;

        if (!prog.topStmts.empty()) {
            if (functions_.count("main")) {
                error(prog.topStmts[0]->line, prog.topStmts[0]->col,
                      "Cannot mix top-level statements with an explicit 'fn main()'",
                      "Move top-level statements inside 'fn main()' or remove 'fn main()'");
            } else {
                FnDecl synthetic;
                synthetic.name = "main";
                synthetic.returnType = Type::makeVoid();
                synthetic.body = std::make_shared<BlockStmt>();
                synthetic.body->stmts = prog.topStmts;
                synthetic.line = prog.topStmts[0]->line;
                synthetic.col = prog.topStmts[0]->col;
                prog.functions.push_back(std::move(synthetic));
                prog.topStmts.clear();
                functions_["main"] = &prog.functions.back();
            }
        }

        if (!functions_.count("main") && !prog.isGame && prog.tests.empty()) {
            error(1, 1, "No 'fn main()', 'test', or game entry point found",
                  "Add 'fn main() { ... }' or 'test \"...\" { ... }'");
            return;
        }

        if (hasUpdate) {
            const FnDecl* up = functions_["update"];
            if (up->params.size() != 1 || up->params[0].type.kind != BaseType::Str) {
                error(up->line, up->col, "'fn update' must take a single 'key: str' parameter", "Example: fn update(key: str) { ... }");
            }
        }

        for (auto& fn : prog.functions) {
            checkFn(fn);
        }
        for (auto& td : prog.tests) {
            pushScope();
            currentRetType_ = Type::makeVoid();
            loopDepth_ = 0;
            checkBlock(td.body);
            popScope();
        }
    }

private:
    std::vector<Diagnostic>* diags_ = nullptr;
    std::unordered_map<std::string, StructDecl*> structs_;
    std::unordered_map<std::string, VarSymbol> globals_;
    std::unordered_map<std::string, FnDecl*> functions_;
    std::vector<std::unordered_map<std::string, VarSymbol>> scopes_;
    Type currentRetType_ = Type::makeVoid();
    int loopDepth_ = 0;

    void error(int line, int col, const std::string& msg, const std::string& hint = "") {
        diags_->push_back({"error", line, col, msg, hint});
    }

    void pushScope() { scopes_.emplace_back(); }
    void popScope() { scopes_.pop_back(); }

    VarSymbol* lookupVar(const std::string& name) {
        for (auto it = scopes_.rbegin(); it != scopes_.rend(); ++it) {
            auto found = it->find(name);
            if (found != it->end()) return &found->second;
        }
        auto g = globals_.find(name);
        if (g != globals_.end()) return &g->second;
        return nullptr;
    }

    void validateType(const Type& t, int line, int col) {
        if (t.kind == BaseType::Struct && !structs_.count(t.structName)) {
            error(line, col, "Unknown type '" + t.structName + "'");
        } else if (t.kind == BaseType::Array && t.elemType) {
            validateType(*t.elemType, line, col);
        }
    }

    void checkFn(FnDecl& fn) {
        pushScope();
        currentRetType_ = fn.returnType;
        for (const auto& p : fn.params) {
            scopes_.back()[p.name] = {p.type, p.isMut};
        }
        checkBlock(fn.body);
        popScope();
    }

    void checkBlock(std::shared_ptr<BlockStmt>& blk) {
        pushScope();
        for (auto& s : blk->stmts) checkStmt(s);
        popScope();
    }

    bool isMutableLValue(const ExprPtr& expr, std::string& rootName) {
        if (auto v = std::dynamic_pointer_cast<VarExpr>(expr)) {
            rootName = v->name;
            VarSymbol* sym = lookupVar(v->name);
            return sym && sym->isMut;
        }
        if (auto idx = std::dynamic_pointer_cast<IndexExpr>(expr)) {
            return isMutableLValue(idx->target, rootName);
        }
        if (auto fld = std::dynamic_pointer_cast<FieldExpr>(expr)) {
            return isMutableLValue(fld->target, rootName);
        }
        return false;
    }

    void checkStmt(StmtPtr& stmt) {
        if (auto blk = std::dynamic_pointer_cast<BlockStmt>(stmt)) {
            checkBlock(blk);
            return;
        }
        if (auto vd = std::dynamic_pointer_cast<VarDeclStmt>(stmt)) {
            Type initType = checkExpr(vd->init);
            if (vd->hasTypeAnnot) {
                validateType(vd->typeAnnot, vd->line, vd->col);
                if (auto al = std::dynamic_pointer_cast<ArrayLitExpr>(vd->init)) {
                    if (al->elements.empty() && vd->typeAnnot.kind == BaseType::Array) {
                        vd->init->inferredType = vd->typeAnnot;
                        initType = vd->typeAnnot;
                    }
                }
                if (initType.kind != BaseType::Unknown && !vd->typeAnnot.equals(initType)) {
                    error(vd->line, vd->col,
                          "Type mismatch for '" + vd->name + "': expected " + vd->typeAnnot.toString() + ", got " + initType.toString());
                }
                scopes_.back()[vd->name] = {vd->typeAnnot, vd->isMut};
            } else {
                if (initType.kind == BaseType::Unknown) {
                    error(vd->line, vd->col, "Cannot infer type for '" + vd->name + "'", "Add an explicit type like ': [i64]'");
                }
                scopes_.back()[vd->name] = {initType, vd->isMut};
            }
            return;
        }
        if (auto as = std::dynamic_pointer_cast<AssignStmt>(stmt)) {
            Type targetType = checkExpr(as->target);
            Type valType = checkExpr(as->value);
            std::string rootName;
            if (!std::dynamic_pointer_cast<VarExpr>(as->target) &&
                !std::dynamic_pointer_cast<IndexExpr>(as->target) &&
                !std::dynamic_pointer_cast<FieldExpr>(as->target)) {
                error(as->line, as->col, "Invalid assignment target");
                return;
            }
            if (!isMutableLValue(as->target, rootName)) {
                error(as->line, as->col,
                      "Cannot mutate immutable binding '" + rootName + "'",
                      "Declare '" + rootName + "' with 'mut " + rootName + " = ...' to allow mutation");
            }
            if (auto al = std::dynamic_pointer_cast<ArrayLitExpr>(as->value)) {
                if (al->elements.empty() && targetType.kind == BaseType::Array) {
                    as->value->inferredType = targetType;
                    valType = targetType;
                }
            }
            if (targetType.kind != BaseType::Unknown && valType.kind != BaseType::Unknown && !targetType.equals(valType)) {
                error(as->line, as->col, "Cannot assign " + valType.toString() + " to " + targetType.toString());
            }
            if (as->op != "=" && targetType.kind != BaseType::I64 && targetType.kind != BaseType::F64) {
                error(as->line, as->col, "Compound assignment '" + as->op + "' requires numeric type");
            }
            if (as->op == "%=" && targetType.kind != BaseType::I64) {
                error(as->line, as->col, "Modulo assignment '%=' requires i64 type");
            }
            return;
        }
        if (auto es = std::dynamic_pointer_cast<ExprStmt>(stmt)) {
            checkExpr(es->expr);
            return;
        }
        if (auto ifs = std::dynamic_pointer_cast<IfStmt>(stmt)) {
            Type ct = checkExpr(ifs->cond);
            if (ct.kind != BaseType::Unknown && ct.kind != BaseType::Bool) {
                error(ifs->line, ifs->col, "If condition must be 'bool', got " + ct.toString());
            }
            checkBlock(ifs->thenBranch);
            if (ifs->elseBranch) checkStmt(ifs->elseBranch);
            return;
        }
        if (auto ms = std::dynamic_pointer_cast<MatchStmt>(stmt)) {
            Type targetType = checkExpr(ms->target);
            for (auto& arm : ms->arms) {
                for (auto& pat : arm.patterns) {
                    Type pt = checkExpr(pat);
                    if (targetType.kind != BaseType::Unknown && pt.kind != BaseType::Unknown && !targetType.equals(pt)) {
                        error(pat->line, pat->col,
                              "Match arm pattern type " + pt.toString() + " does not match " + targetType.toString());
                    }
                }
                checkBlock(arm.body);
            }
            return;
        }
        if (auto ws = std::dynamic_pointer_cast<WhileStmt>(stmt)) {
            Type ct = checkExpr(ws->cond);
            if (ct.kind != BaseType::Unknown && ct.kind != BaseType::Bool) {
                error(ws->line, ws->col, "While condition must be 'bool', got " + ct.toString());
            }
            loopDepth_++;
            checkBlock(ws->body);
            loopDepth_--;
            return;
        }
        if (auto fr = std::dynamic_pointer_cast<ForRangeStmt>(stmt)) {
            Type st = checkExpr(fr->start);
            Type et = checkExpr(fr->end);
            if (st.kind != BaseType::Unknown && st.kind != BaseType::I64) {
                error(fr->line, fr->col, "Range start must be i64, got " + st.toString());
            }
            if (et.kind != BaseType::Unknown && et.kind != BaseType::I64) {
                error(fr->line, fr->col, "Range end must be i64, got " + et.toString());
            }
            pushScope();
            scopes_.back()[fr->varName] = {Type::makeI64(), false};
            loopDepth_++;
            checkBlock(fr->body);
            loopDepth_--;
            popScope();
            return;
        }
        if (auto fi = std::dynamic_pointer_cast<ForInStmt>(stmt)) {
            Type itType = checkExpr(fi->iterable);
            Type elemType = Type::makeI64();
            if (itType.kind == BaseType::Array && itType.elemType) {
                elemType = *itType.elemType;
            } else if (itType.kind != BaseType::Unknown) {
                error(fi->line, fi->col, "'for ... in' requires an array [T], got " + itType.toString());
            }
            fi->elemType = elemType;
            pushScope();
            scopes_.back()[fi->varName] = {elemType, false};
            loopDepth_++;
            checkBlock(fi->body);
            loopDepth_--;
            popScope();
            return;
        }
        if (auto rs = std::dynamic_pointer_cast<ReturnStmt>(stmt)) {
            if (!rs->value) {
                if (currentRetType_.kind != BaseType::Void) {
                    error(rs->line, rs->col, "Function expects return value of type " + currentRetType_.toString());
                }
            } else {
                Type rt = checkExpr(rs->value);
                if (rt.kind != BaseType::Unknown && !rt.equals(currentRetType_)) {
                    error(rs->line, rs->col, "Return type mismatch: expected " + currentRetType_.toString() + ", got " + rt.toString());
                }
            }
            return;
        }
        if (auto bs = std::dynamic_pointer_cast<BreakStmt>(stmt)) {
            if (loopDepth_ == 0) error(bs->line, bs->col, "'break' used outside of a loop");
            return;
        }
        if (auto cs = std::dynamic_pointer_cast<ContinueStmt>(stmt)) {
            if (loopDepth_ == 0) error(cs->line, cs->col, "'continue' used outside of a loop");
            return;
        }
    }

    Type checkExpr(ExprPtr& expr) {
        if (!expr) return Type::makeVoid();
        if (std::dynamic_pointer_cast<IntExpr>(expr)) { expr->inferredType = Type::makeI64(); return expr->inferredType; }
        if (std::dynamic_pointer_cast<FloatExpr>(expr)) { expr->inferredType = Type::makeF64(); return expr->inferredType; }
        if (std::dynamic_pointer_cast<BoolExpr>(expr)) { expr->inferredType = Type::makeBool(); return expr->inferredType; }
        if (std::dynamic_pointer_cast<StrExpr>(expr)) { expr->inferredType = Type::makeStr(); return expr->inferredType; }

        if (auto v = std::dynamic_pointer_cast<VarExpr>(expr)) {
            VarSymbol* sym = lookupVar(v->name);
            if (!sym) {
                error(v->line, v->col, "Undefined variable '" + v->name + "'");
                return Type{};
            }
            v->inferredType = sym->type;
            return sym->type;
        }

        if (auto u = std::dynamic_pointer_cast<UnaryExpr>(expr)) {
            Type ot = checkExpr(u->operand);
            if (u->op == "-") {
                if (ot.kind == BaseType::I64 || ot.kind == BaseType::F64) {
                    if (auto iv = std::dynamic_pointer_cast<IntExpr>(u->operand)) {
                        auto folded = std::make_shared<IntExpr>();
                        folded->line = u->line; folded->col = u->col;
                        folded->value = -iv->value;
                        folded->inferredType = Type::makeI64();
                        expr = folded;
                        constantsFolded++;
                        return folded->inferredType;
                    }
                    if (auto fv = std::dynamic_pointer_cast<FloatExpr>(u->operand)) {
                        auto folded = std::make_shared<FloatExpr>();
                        folded->line = u->line; folded->col = u->col;
                        folded->value = -fv->value;
                        folded->inferredType = Type::makeF64();
                        expr = folded;
                        constantsFolded++;
                        return folded->inferredType;
                    }
                    u->inferredType = ot;
                    return ot;
                }
                if (ot.kind != BaseType::Unknown) error(u->line, u->col, "Unary '-' requires numeric operand");
            } else if (u->op == "!") {
                if (ot.kind == BaseType::Bool) {
                    if (auto bv = std::dynamic_pointer_cast<BoolExpr>(u->operand)) {
                        auto folded = std::make_shared<BoolExpr>();
                        folded->line = u->line; folded->col = u->col;
                        folded->value = !bv->value;
                        folded->inferredType = Type::makeBool();
                        expr = folded;
                        constantsFolded++;
                        return folded->inferredType;
                    }
                    u->inferredType = Type::makeBool();
                    return u->inferredType;
                }
                if (ot.kind != BaseType::Unknown) error(u->line, u->col, "Unary '!' requires bool operand");
            }
            return Type{};
        }

        if (auto b = std::dynamic_pointer_cast<BinaryExpr>(expr)) {
            Type lt = checkExpr(b->left);
            Type rt = checkExpr(b->right);
            if (lt.kind == BaseType::Unknown || rt.kind == BaseType::Unknown) return Type{};

            if (b->op == "+" || b->op == "-" || b->op == "*" || b->op == "/" || b->op == "%") {
                if (b->op == "+" && lt.kind == BaseType::Str && rt.kind == BaseType::Str) {
                    if (auto ls = std::dynamic_pointer_cast<StrExpr>(b->left)) {
                        if (auto rs = std::dynamic_pointer_cast<StrExpr>(b->right)) {
                            auto folded = std::make_shared<StrExpr>();
                            folded->line = b->line; folded->col = b->col;
                            folded->value = ls->value + rs->value;
                            folded->inferredType = Type::makeStr();
                            expr = folded;
                            constantsFolded++;
                            return folded->inferredType;
                        }
                    }
                    b->inferredType = Type::makeStr();
                    return b->inferredType;
                }
                if (!lt.equals(rt) || (lt.kind != BaseType::I64 && lt.kind != BaseType::F64)) {
                    error(b->line, b->col, "Operator '" + b->op + "' incompatible with types " + lt.toString() + " and " + rt.toString());
                    return Type{};
                }
                if (b->op == "%" && lt.kind != BaseType::I64) {
                    error(b->line, b->col, "Operator '%' requires i64 operands");
                    return Type{};
                }
                if (lt.kind == BaseType::I64) {
                    if (auto li = std::dynamic_pointer_cast<IntExpr>(b->left)) {
                        if (auto ri = std::dynamic_pointer_cast<IntExpr>(b->right)) {
                            if (!((b->op == "/" || b->op == "%") && ri->value == 0)) {
                                int64_t res = 0;
                                if (b->op == "+") res = li->value + ri->value;
                                else if (b->op == "-") res = li->value - ri->value;
                                else if (b->op == "*") res = li->value * ri->value;
                                else if (b->op == "/") res = li->value / ri->value;
                                else if (b->op == "%") res = li->value % ri->value;
                                auto folded = std::make_shared<IntExpr>();
                                folded->line = b->line; folded->col = b->col;
                                folded->value = res;
                                folded->inferredType = Type::makeI64();
                                expr = folded;
                                constantsFolded++;
                                return folded->inferredType;
                            }
                        }
                    }
                }
                b->inferredType = lt;
                return lt;
            }
            if (b->op == "==" || b->op == "!=") {
                if (!lt.equals(rt)) {
                    error(b->line, b->col, "Cannot compare " + lt.toString() + " with " + rt.toString());
                    return Type{};
                }
                b->inferredType = Type::makeBool();
                return b->inferredType;
            }
            if (b->op == "<" || b->op == "<=" || b->op == ">" || b->op == ">=") {
                if (!lt.equals(rt) || (lt.kind != BaseType::I64 && lt.kind != BaseType::F64 && lt.kind != BaseType::Str)) {
                    error(b->line, b->col, "Ordering '" + b->op + "' requires matching numeric or str types");
                    return Type{};
                }
                b->inferredType = Type::makeBool();
                return b->inferredType;
            }
            if (b->op == "&&" || b->op == "||") {
                if (lt.kind != BaseType::Bool || rt.kind != BaseType::Bool) {
                    error(b->line, b->col, "Logical '" + b->op + "' requires bool operands");
                    return Type{};
                }
                b->inferredType = Type::makeBool();
                return b->inferredType;
            }
        }

        if (auto al = std::dynamic_pointer_cast<ArrayLitExpr>(expr)) {
            if (al->elements.empty()) {
                return Type{};
            }
            Type firstT = checkExpr(al->elements[0]);
            for (size_t i = 1; i < al->elements.size(); ++i) {
                Type et = checkExpr(al->elements[i]);
                if (firstT.kind != BaseType::Unknown && et.kind != BaseType::Unknown && !firstT.equals(et)) {
                    error(al->elements[i]->line, al->elements[i]->col,
                          "Array element type mismatch: expected " + firstT.toString() + ", got " + et.toString());
                }
            }
            if (firstT.kind == BaseType::Unknown) return Type{};
            al->inferredType = Type::makeArray(firstT);
            return al->inferredType;
        }

        if (auto idx = std::dynamic_pointer_cast<IndexExpr>(expr)) {
            Type tt = checkExpr(idx->target);
            Type it = checkExpr(idx->index);
            if (it.kind != BaseType::Unknown && it.kind != BaseType::I64) {
                error(idx->index->line, idx->index->col, "Array index must be i64, got " + it.toString());
            }
            if (tt.kind == BaseType::Array && tt.elemType) {
                idx->inferredType = *tt.elemType;
                return idx->inferredType;
            }
            if (tt.kind != BaseType::Unknown) {
                error(idx->line, idx->col, "Cannot index non-array type " + tt.toString());
            }
            return Type{};
        }

        if (auto fld = std::dynamic_pointer_cast<FieldExpr>(expr)) {
            Type tt = checkExpr(fld->target);
            if (tt.kind == BaseType::Struct) {
                auto sit = structs_.find(tt.structName);
                if (sit != structs_.end()) {
                    for (const auto& f : sit->second->fields) {
                        if (f.name == fld->field) {
                            fld->inferredType = f.type;
                            return f.type;
                        }
                    }
                    error(fld->line, fld->col, "Struct '" + tt.structName + "' has no field '" + fld->field + "'");
                }
            } else if (tt.kind != BaseType::Unknown) {
                error(fld->line, fld->col, "Field access '.' requires struct type, got " + tt.toString());
            }
            return Type{};
        }

        if (auto sl = std::dynamic_pointer_cast<StructLitExpr>(expr)) {
            auto sit = structs_.find(sl->structName);
            if (sit == structs_.end()) {
                error(sl->line, sl->col, "Unknown struct '" + sl->structName + "'");
                return Type{};
            }
            const StructDecl* sd = sit->second;
            std::unordered_map<std::string, bool> seen;
            for (auto& f : sl->fields) {
                Type vt = checkExpr(f.value);
                seen[f.name] = true;
                bool found = false;
                for (const auto& df : sd->fields) {
                    if (df.name == f.name) {
                        found = true;
                        if (vt.kind != BaseType::Unknown && !df.type.equals(vt)) {
                            error(f.line, f.col, "Field '" + f.name + "' expects " + df.type.toString() + ", got " + vt.toString());
                        }
                        break;
                    }
                }
                if (!found) error(f.line, f.col, "Unknown field '" + f.name + "' on struct '" + sl->structName + "'");
            }
            for (const auto& df : sd->fields) {
                if (!seen.count(df.name)) {
                    error(sl->line, sl->col, "Missing field '" + df.name + "' in '" + sl->structName + "' literal");
                }
            }
            sl->inferredType = Type::makeStruct(sl->structName);
            return sl->inferredType;
        }

        if (auto call = std::dynamic_pointer_cast<CallExpr>(expr)) {
            return checkCall(call);
        }

        return Type{};
    }

    Type checkCall(std::shared_ptr<CallExpr>& call) {
        const std::string& fn = call->callee;
        auto requireArgCount = [&](size_t n) -> bool {
            if (call->args.size() != n) {
                error(call->line, call->col, "'" + fn + "' expects " + std::to_string(n) + " argument(s)");
                return false;
            }
            return true;
        };

        if (fn == "print" || fn == "println") {
            for (auto& a : call->args) checkExpr(a);
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "len") {
            if (!requireArgCount(1)) return Type::makeI64();
            Type at = checkExpr(call->args[0]);
            if (at.kind != BaseType::Unknown && at.kind != BaseType::Array && at.kind != BaseType::Str) {
                error(call->line, call->col, "'len' expects array or str, got " + at.toString());
            }
            call->inferredType = Type::makeI64();
            return call->inferredType;
        }
        if (fn == "push") {
            if (!requireArgCount(2)) return Type::makeVoid();
            Type at = checkExpr(call->args[0]);
            Type vt = checkExpr(call->args[1]);
            std::string root;
            if (!isMutableLValue(call->args[0], root)) {
                error(call->line, call->col, "Cannot push to immutable array '" + (root.empty() ? "expr" : root) + "'",
                      "Declare the array with 'mut' to push elements");
            }
            if (at.kind == BaseType::Array && at.elemType && vt.kind != BaseType::Unknown && !at.elemType->equals(vt)) {
                error(call->line, call->col, "Cannot push " + vt.toString() + " into " + at.toString());
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "pop") {
            if (!requireArgCount(1)) return Type{};
            Type at = checkExpr(call->args[0]);
            std::string root;
            if (!isMutableLValue(call->args[0], root)) {
                error(call->line, call->col, "Cannot pop from immutable array '" + root + "'", "Declare with 'mut'");
            }
            if (at.kind == BaseType::Array && at.elemType) {
                call->inferredType = *at.elemType;
                return call->inferredType;
            }
            error(call->line, call->col, "'pop' expects an array");
            return Type{};
        }
        if (fn == "insert") {
            if (!requireArgCount(3)) return Type::makeVoid();
            Type at = checkExpr(call->args[0]);
            Type it = checkExpr(call->args[1]);
            Type vt = checkExpr(call->args[2]);
            std::string root;
            if (!isMutableLValue(call->args[0], root)) {
                error(call->line, call->col, "Cannot insert into immutable array '" + root + "'", "Declare with 'mut'");
            }
            if (it.kind != BaseType::Unknown && it.kind != BaseType::I64) {
                error(call->args[1]->line, call->args[1]->col, "'insert' index must be i64");
            }
            if (at.kind == BaseType::Array && at.elemType && vt.kind != BaseType::Unknown && !at.elemType->equals(vt)) {
                error(call->line, call->col, "Cannot insert " + vt.toString() + " into " + at.toString());
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "remove_at") {
            if (!requireArgCount(2)) return Type{};
            Type at = checkExpr(call->args[0]);
            Type it = checkExpr(call->args[1]);
            std::string root;
            if (!isMutableLValue(call->args[0], root)) {
                error(call->line, call->col, "Cannot remove_at from immutable array '" + root + "'", "Declare with 'mut'");
            }
            if (it.kind != BaseType::Unknown && it.kind != BaseType::I64) {
                error(call->args[1]->line, call->args[1]->col, "'remove_at' index must be i64");
            }
            if (at.kind == BaseType::Array && at.elemType) {
                call->inferredType = *at.elemType;
                return call->inferredType;
            }
            error(call->line, call->col, "'remove_at' expects an array");
            return Type{};
        }
        if (fn == "clear") {
            if (!requireArgCount(1)) return Type::makeVoid();
            Type at = checkExpr(call->args[0]);
            std::string root;
            if (!isMutableLValue(call->args[0], root)) {
                error(call->line, call->col, "Cannot clear immutable array '" + root + "'", "Declare with 'mut'");
            }
            if (at.kind != BaseType::Unknown && at.kind != BaseType::Array) {
                error(call->line, call->col, "'clear' expects an array");
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "contains") {
            if (!requireArgCount(2)) return Type::makeBool();
            Type ct = checkExpr(call->args[0]);
            Type vt = checkExpr(call->args[1]);
            if (ct.kind == BaseType::Array && ct.elemType) {
                if (vt.kind != BaseType::Unknown && !ct.elemType->equals(vt)) {
                    error(call->line, call->col, "'contains' element type mismatch");
                }
            } else if (ct.kind == BaseType::Str) {
                if (vt.kind != BaseType::Unknown && vt.kind != BaseType::Str) {
                    error(call->line, call->col, "'contains' on str expects str needle");
                }
            } else if (ct.kind != BaseType::Unknown) {
                error(call->line, call->col, "'contains' expects array or str");
            }
            call->inferredType = Type::makeBool();
            return call->inferredType;
        }
        if (fn == "str_at") {
            if (!requireArgCount(2)) return Type::makeStr();
            Type st = checkExpr(call->args[0]);
            Type it = checkExpr(call->args[1]);
            if (st.kind != BaseType::Unknown && st.kind != BaseType::Str) error(call->line, call->col, "'str_at' expects str");
            if (it.kind != BaseType::Unknown && it.kind != BaseType::I64) error(call->line, call->col, "'str_at' index must be i64");
            call->inferredType = Type::makeStr();
            return call->inferredType;
        }
        if (fn == "substr") {
            if (!requireArgCount(3)) return Type::makeStr();
            Type st = checkExpr(call->args[0]);
            Type a = checkExpr(call->args[1]);
            Type b = checkExpr(call->args[2]);
            if (st.kind != BaseType::Unknown && st.kind != BaseType::Str) error(call->line, call->col, "'substr' expects str");
            if ((a.kind != BaseType::Unknown && a.kind != BaseType::I64) || (b.kind != BaseType::Unknown && b.kind != BaseType::I64)) {
                error(call->line, call->col, "'substr' start and length must be i64");
            }
            call->inferredType = Type::makeStr();
            return call->inferredType;
        }
        if (fn == "to_str") {
            if (!requireArgCount(1)) return Type::makeStr();
            checkExpr(call->args[0]);
            call->inferredType = Type::makeStr();
            return call->inferredType;
        }
        if (fn == "to_f64") {
            if (!requireArgCount(1)) return Type::makeF64();
            checkExpr(call->args[0]);
            call->inferredType = Type::makeF64();
            return call->inferredType;
        }
        if (fn == "to_i64") {
            if (!requireArgCount(1)) return Type::makeI64();
            checkExpr(call->args[0]);
            call->inferredType = Type::makeI64();
            return call->inferredType;
        }
        if (fn == "sqrt" || fn == "sin" || fn == "cos" || fn == "tan" || fn == "floor" || fn == "ceil" || fn == "round") {
            if (!requireArgCount(1)) return Type::makeF64();
            Type at = checkExpr(call->args[0]);
            if (at.kind != BaseType::Unknown && at.kind != BaseType::F64) {
                error(call->line, call->col, "'" + fn + "' expects f64 (use to_f64(x) to convert)");
            }
            call->inferredType = Type::makeF64();
            return call->inferredType;
        }
        if (fn == "pow" || fn == "atan2") {
            if (!requireArgCount(2)) return Type::makeF64();
            Type a = checkExpr(call->args[0]);
            Type b = checkExpr(call->args[1]);
            if ((a.kind != BaseType::Unknown && a.kind != BaseType::F64) || (b.kind != BaseType::Unknown && b.kind != BaseType::F64)) {
                error(call->line, call->col, "'" + fn + "' expects f64 arguments");
            }
            call->inferredType = Type::makeF64();
            return call->inferredType;
        }
        if (fn == "abs" || fn == "min" || fn == "max" || fn == "clamp") {
            size_t expected = (fn == "abs") ? 1 : (fn == "clamp" ? 3 : 2);
            if (!requireArgCount(expected)) return Type{};
            Type t0 = checkExpr(call->args[0]);
            for (size_t i = 1; i < expected; ++i) {
                Type ti = checkExpr(call->args[i]);
                if (t0.kind != BaseType::Unknown && ti.kind != BaseType::Unknown && !t0.equals(ti)) {
                    error(call->line, call->col, "'" + fn + "' arguments must have matching numeric types");
                }
            }
            call->inferredType = t0;
            return t0;
        }
        if (fn == "seed_rand") {
            if (!requireArgCount(1)) return Type::makeVoid();
            Type a = checkExpr(call->args[0]);
            if (a.kind != BaseType::Unknown && a.kind != BaseType::I64) error(call->line, call->col, "'seed_rand' expects i64");
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "rand_int") {
            if (!requireArgCount(2)) return Type::makeI64();
            Type a = checkExpr(call->args[0]);
            Type b = checkExpr(call->args[1]);
            if ((a.kind != BaseType::Unknown && a.kind != BaseType::I64) || (b.kind != BaseType::Unknown && b.kind != BaseType::I64)) {
                error(call->line, call->col, "'rand_int' expects (i64, i64)");
            }
            call->inferredType = Type::makeI64();
            return call->inferredType;
        }
        if (fn == "rand_f64") {
            if (!requireArgCount(0)) return Type::makeF64();
            call->inferredType = Type::makeF64();
            return call->inferredType;
        }
        if (fn == "clock_ns" || fn == "clock_ms") {
            if (!requireArgCount(0)) return Type::makeI64();
            call->inferredType = Type::makeI64();
            return call->inferredType;
        }
        // 2D Game Canvas Intrinsics
        if (fn == "canvas_init") {
            if (!requireArgCount(2)) return Type::makeVoid();
            for (auto& a : call->args) {
                Type t = checkExpr(a);
                if (t.kind != BaseType::Unknown && t.kind != BaseType::I64) error(a->line, a->col, "'canvas_init' expects i64 dimensions");
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "clear_screen") {
            if (!requireArgCount(3)) return Type::makeVoid();
            for (auto& a : call->args) {
                Type t = checkExpr(a);
                if (t.kind != BaseType::Unknown && t.kind != BaseType::I64) error(a->line, a->col, "'clear_screen' expects i64 RGB values");
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "draw_rect" || fn == "draw_line") {
            if (!requireArgCount(7)) return Type::makeVoid();
            for (auto& a : call->args) {
                Type t = checkExpr(a);
                if (t.kind != BaseType::Unknown && t.kind != BaseType::I64) error(a->line, a->col, "'" + fn + "' expects i64 arguments");
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "draw_circle") {
            if (!requireArgCount(6)) return Type::makeVoid();
            for (auto& a : call->args) {
                Type t = checkExpr(a);
                if (t.kind != BaseType::Unknown && t.kind != BaseType::I64) error(a->line, a->col, "'draw_circle' expects i64 arguments");
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "draw_text") {
            if (!requireArgCount(7)) return Type::makeVoid();
            Type t0 = checkExpr(call->args[0]);
            if (t0.kind != BaseType::Unknown && t0.kind != BaseType::Str) error(call->args[0]->line, call->args[0]->col, "'draw_text' first argument must be str");
            for (size_t i = 1; i < 7; ++i) {
                Type t = checkExpr(call->args[i]);
                if (t.kind != BaseType::Unknown && t.kind != BaseType::I64) error(call->args[i]->line, call->args[i]->col, "'draw_text' numeric args must be i64");
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "assert") {
            if (call->args.size() < 1 || call->args.size() > 2) {
                error(call->line, call->col, "'assert' expects 1 or 2 arguments (cond, message?)");
                return Type::makeVoid();
            }
            Type ct = checkExpr(call->args[0]);
            if (ct.kind != BaseType::Unknown && ct.kind != BaseType::Bool) {
                error(call->args[0]->line, call->args[0]->col, "'assert' condition must be bool");
            }
            if (call->args.size() == 2) {
                Type mt = checkExpr(call->args[1]);
                if (mt.kind != BaseType::Unknown && mt.kind != BaseType::Str) {
                    error(call->args[1]->line, call->args[1]->col, "'assert' message must be str");
                }
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "assert_eq") {
            if (!requireArgCount(2)) return Type::makeVoid();
            Type a = checkExpr(call->args[0]);
            Type b = checkExpr(call->args[1]);
            if (a.kind != BaseType::Unknown && b.kind != BaseType::Unknown && !a.equals(b)) {
                error(call->line, call->col, "'assert_eq' type mismatch: " + a.toString() + " vs " + b.toString());
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }
        if (fn == "trim" || fn == "upper" || fn == "lower") {
            if (!requireArgCount(1)) return Type::makeStr();
            Type st = checkExpr(call->args[0]);
            if (st.kind != BaseType::Unknown && st.kind != BaseType::Str) {
                error(call->line, call->col, "'" + fn + "' expects str");
            }
            call->inferredType = Type::makeStr();
            return call->inferredType;
        }
        if (fn == "starts_with" || fn == "ends_with") {
            if (!requireArgCount(2)) return Type::makeBool();
            Type a = checkExpr(call->args[0]);
            Type b = checkExpr(call->args[1]);
            if ((a.kind != BaseType::Unknown && a.kind != BaseType::Str) ||
                (b.kind != BaseType::Unknown && b.kind != BaseType::Str)) {
                error(call->line, call->col, "'" + fn + "' expects (str, str)");
            }
            call->inferredType = Type::makeBool();
            return call->inferredType;
        }
        if (fn == "split") {
            if (!requireArgCount(2)) return Type::makeArray(Type::makeStr());
            Type a = checkExpr(call->args[0]);
            Type b = checkExpr(call->args[1]);
            if ((a.kind != BaseType::Unknown && a.kind != BaseType::Str) ||
                (b.kind != BaseType::Unknown && b.kind != BaseType::Str)) {
                error(call->line, call->col, "'split' expects (str, str)");
            }
            call->inferredType = Type::makeArray(Type::makeStr());
            return call->inferredType;
        }
        if (fn == "join") {
            if (!requireArgCount(2)) return Type::makeStr();
            Type a = checkExpr(call->args[0]);
            Type b = checkExpr(call->args[1]);
            if (a.kind != BaseType::Unknown && (a.kind != BaseType::Array || !a.elemType || a.elemType->kind != BaseType::Str)) {
                error(call->args[0]->line, call->args[0]->col, "'join' expects [str] as first argument");
            }
            if (b.kind != BaseType::Unknown && b.kind != BaseType::Str) {
                error(call->args[1]->line, call->args[1]->col, "'join' separator must be str");
            }
            call->inferredType = Type::makeStr();
            return call->inferredType;
        }
        if (fn == "replace") {
            if (!requireArgCount(3)) return Type::makeStr();
            for (auto& a : call->args) {
                Type t = checkExpr(a);
                if (t.kind != BaseType::Unknown && t.kind != BaseType::Str) {
                    error(a->line, a->col, "'replace' expects str arguments");
                }
            }
            call->inferredType = Type::makeStr();
            return call->inferredType;
        }
        if (fn == "sort" || fn == "reverse") {
            if (!requireArgCount(1)) return Type::makeVoid();
            Type at = checkExpr(call->args[0]);
            std::string root;
            if (!isMutableLValue(call->args[0], root)) {
                error(call->line, call->col, "Cannot " + fn + " immutable array '" + root + "'", "Declare with 'mut'");
            }
            if (at.kind != BaseType::Unknown && at.kind != BaseType::Array) {
                error(call->line, call->col, "'" + fn + "' expects an array");
            } else if (fn == "sort" && at.kind == BaseType::Array && at.elemType) {
                auto ek = at.elemType->kind;
                if (ek != BaseType::I64 && ek != BaseType::F64 && ek != BaseType::Str) {
                    error(call->line, call->col, "'sort' supports [i64], [f64], and [str]");
                }
            }
            call->inferredType = Type::makeVoid();
            return call->inferredType;
        }

        auto fit = functions_.find(fn);
        if (fit == functions_.end()) {
            error(call->line, call->col, "Undefined function '" + fn + "'");
            return Type{};
        }
        const FnDecl* fdecl = fit->second;
        if (call->args.size() != fdecl->params.size()) {
            error(call->line, call->col,
                  "Function '" + fdecl->name + "' expects " + std::to_string(fdecl->params.size()) +
                  " argument(s), got " + std::to_string(call->args.size()));
            return fdecl->returnType;
        }
        for (size_t i = 0; i < call->args.size(); ++i) {
            Type at = checkExpr(call->args[i]);
            if (at.kind != BaseType::Unknown && !fdecl->params[i].type.equals(at)) {
                error(call->args[i]->line, call->args[i]->col,
                      "Argument " + std::to_string(i + 1) + " ('" + fdecl->params[i].name + "') expects " +
                      fdecl->params[i].type.toString() + ", got " + at.toString());
            }
            if (fdecl->params[i].isMut) {
                std::string root;
                if (!isMutableLValue(call->args[i], root)) {
                    error(call->args[i]->line, call->args[i]->col,
                          "Parameter '" + fdecl->params[i].name + "' requires a mutable ('mut') argument",
                          "Declare '" + (root.empty() ? "variable" : root) + "' with 'mut'");
                }
            }
        }
        call->inferredType = fdecl->returnType;
        return fdecl->returnType;
    }
};

// ============================================================================
// 6. Bytecode IR & Fast POD Virtual Machine (written in C++20)
// ============================================================================

enum class OpCode : uint8_t {
    PUSH_INT,
    PUSH_FLOAT,
    PUSH_BOOL,
    PUSH_STR,
    PUSH_VOID,
    POP,
    DUP,
    LOAD_LOCAL,
    STORE_LOCAL,
    LOAD_GLOBAL,
    STORE_GLOBAL,
    ADD,
    SUB,
    MUL,
    DIV,
    MOD,
    NEG,
    NOT,
    EQ,
    NEQ,
    LT,
    LTE,
    GT,
    GTE,
    JMP,
    JMP_IF_FALSE,
    JMP_IF_TRUE,
    MAKE_ARRAY,
    ARRAY_GET,
    ARRAY_SET,
    ARRAY_LEN,
    MAKE_STRUCT,
    FIELD_GET,
    FIELD_SET,
    CALL,
    CALL_BUILTIN,
    RET,
    HALT
};

static const char* opName(OpCode op) {
    switch (op) {
        case OpCode::PUSH_INT: return "PUSH_INT";
        case OpCode::PUSH_FLOAT: return "PUSH_FLOAT";
        case OpCode::PUSH_BOOL: return "PUSH_BOOL";
        case OpCode::PUSH_STR: return "PUSH_STR";
        case OpCode::PUSH_VOID: return "PUSH_VOID";
        case OpCode::POP: return "POP";
        case OpCode::DUP: return "DUP";
        case OpCode::LOAD_LOCAL: return "LOAD_LOCAL";
        case OpCode::STORE_LOCAL: return "STORE_LOCAL";
        case OpCode::LOAD_GLOBAL: return "LOAD_GLOBAL";
        case OpCode::STORE_GLOBAL: return "STORE_GLOBAL";
        case OpCode::ADD: return "ADD";
        case OpCode::SUB: return "SUB";
        case OpCode::MUL: return "MUL";
        case OpCode::DIV: return "DIV";
        case OpCode::MOD: return "MOD";
        case OpCode::NEG: return "NEG";
        case OpCode::NOT: return "NOT";
        case OpCode::EQ: return "EQ";
        case OpCode::NEQ: return "NEQ";
        case OpCode::LT: return "LT";
        case OpCode::LTE: return "LTE";
        case OpCode::GT: return "GT";
        case OpCode::GTE: return "GTE";
        case OpCode::JMP: return "JMP";
        case OpCode::JMP_IF_FALSE: return "JMP_IF_FALSE";
        case OpCode::JMP_IF_TRUE: return "JMP_IF_TRUE";
        case OpCode::MAKE_ARRAY: return "MAKE_ARRAY";
        case OpCode::ARRAY_GET: return "ARRAY_GET";
        case OpCode::ARRAY_SET: return "ARRAY_SET";
        case OpCode::ARRAY_LEN: return "ARRAY_LEN";
        case OpCode::MAKE_STRUCT: return "MAKE_STRUCT";
        case OpCode::FIELD_GET: return "FIELD_GET";
        case OpCode::FIELD_SET: return "FIELD_SET";
        case OpCode::CALL: return "CALL";
        case OpCode::CALL_BUILTIN: return "CALL_BUILTIN";
        case OpCode::RET: return "RET";
        case OpCode::HALT: return "HALT";
    }
    return "NOP";
}

enum class BuiltinId : uint8_t {
    Print, Println, Len, Push, Pop, Insert, RemoveAt, Clear, Contains,
    StrAt, Substr, ToStr, ToF64, ToI64,
    Sqrt, Pow, Sin, Cos, Tan, Atan2, Floor, Ceil, Round,
    Abs, Min, Max, Clamp,
    SeedRand, RandInt, RandF64, ClockNs, ClockMs,
    CanvasInit, ClearScreen, DrawRect, DrawCircle, DrawLine, DrawText,
    Assert, AssertEq, Trim, Upper, Lower, StartsWith, EndsWith, Split, Join, Replace, Sort, Reverse,
    Unknown
};

static BuiltinId resolveBuiltinId(const std::string& name) {
    if (name == "print") return BuiltinId::Print;
    if (name == "println") return BuiltinId::Println;
    if (name == "len") return BuiltinId::Len;
    if (name == "push") return BuiltinId::Push;
    if (name == "pop") return BuiltinId::Pop;
    if (name == "insert") return BuiltinId::Insert;
    if (name == "remove_at") return BuiltinId::RemoveAt;
    if (name == "clear") return BuiltinId::Clear;
    if (name == "contains") return BuiltinId::Contains;
    if (name == "str_at") return BuiltinId::StrAt;
    if (name == "substr") return BuiltinId::Substr;
    if (name == "to_str") return BuiltinId::ToStr;
    if (name == "to_f64") return BuiltinId::ToF64;
    if (name == "to_i64") return BuiltinId::ToI64;
    if (name == "sqrt") return BuiltinId::Sqrt;
    if (name == "pow") return BuiltinId::Pow;
    if (name == "sin") return BuiltinId::Sin;
    if (name == "cos") return BuiltinId::Cos;
    if (name == "tan") return BuiltinId::Tan;
    if (name == "atan2") return BuiltinId::Atan2;
    if (name == "floor") return BuiltinId::Floor;
    if (name == "ceil") return BuiltinId::Ceil;
    if (name == "round") return BuiltinId::Round;
    if (name == "abs") return BuiltinId::Abs;
    if (name == "min") return BuiltinId::Min;
    if (name == "max") return BuiltinId::Max;
    if (name == "clamp") return BuiltinId::Clamp;
    if (name == "seed_rand") return BuiltinId::SeedRand;
    if (name == "rand_int") return BuiltinId::RandInt;
    if (name == "rand_f64") return BuiltinId::RandF64;
    if (name == "clock_ns") return BuiltinId::ClockNs;
    if (name == "clock_ms") return BuiltinId::ClockMs;
    if (name == "canvas_init") return BuiltinId::CanvasInit;
    if (name == "clear_screen") return BuiltinId::ClearScreen;
    if (name == "draw_rect") return BuiltinId::DrawRect;
    if (name == "draw_circle") return BuiltinId::DrawCircle;
    if (name == "draw_line") return BuiltinId::DrawLine;
    if (name == "draw_text") return BuiltinId::DrawText;
    if (name == "assert") return BuiltinId::Assert;
    if (name == "assert_eq") return BuiltinId::AssertEq;
    if (name == "trim") return BuiltinId::Trim;
    if (name == "upper") return BuiltinId::Upper;
    if (name == "lower") return BuiltinId::Lower;
    if (name == "starts_with") return BuiltinId::StartsWith;
    if (name == "ends_with") return BuiltinId::EndsWith;
    if (name == "split") return BuiltinId::Split;
    if (name == "join") return BuiltinId::Join;
    if (name == "replace") return BuiltinId::Replace;
    if (name == "sort") return BuiltinId::Sort;
    if (name == "reverse") return BuiltinId::Reverse;
    return BuiltinId::Unknown;
}

struct Instruction {
    OpCode op;
    uint16_t extra1 = 0; // arity or builtin id
    uint16_t extra2 = 0; // slotCount
    int64_t arg1 = 0;
    int64_t arg2 = 0;
    std::string strArg;
    std::string comment;
};

struct BytecodeModule {
    struct TestEntry {
        std::string name;
        size_t addr = 0;
        int locals = 0;
    };
    std::vector<Instruction> code;
    std::unordered_map<std::string, size_t> fnAddrs;
    std::unordered_map<std::string, int> fnArity;
    std::unordered_map<std::string, int> fnLocals;
    std::unordered_map<std::string, int> globalSlots;
    std::unordered_map<std::string, std::unordered_map<std::string, int>> structFieldIndex;
    std::vector<TestEntry> tests;
    size_t initGlobalsAddr = 0;
    bool isGame = false;
    int globalCount = 0;
};

class BytecodeCompiler {
public:
    BytecodeModule compile(const Program& prog) {
        BytecodeModule mod;
        mod.isGame = prog.isGame;
        for (const auto& sd : prog.structs) {
            for (size_t i = 0; i < sd.fields.size(); ++i) {
                mod.structFieldIndex[sd.name][sd.fields[i].name] = (int)i;
            }
        }
        for (size_t i = 0; i < prog.globals.size(); ++i) {
            mod.globalSlots[prog.globals[i]->name] = (int)i;
        }
        mod.globalCount = (int)prog.globals.size();
        mod_ = &mod;

        size_t bootJump = emit(OpCode::JMP, 0, 0, "", "entry -> bootstrap");

        std::vector<size_t> callPatchIndices;
        std::vector<std::string> callPatchNames;

        // Compile global initialization routine
        mod.initGlobalsAddr = mod.code.size();
        for (const auto& g : prog.globals) {
            compileExpr(g->init, callPatchIndices, callPatchNames);
            emit(OpCode::STORE_GLOBAL, mod.globalSlots[g->name], 0, "", "global " + g->name);
        }
        emit(OpCode::HALT, 0, 0, "", "end globals init");

        // Compile all functions
        for (const auto& fn : prog.functions) {
            mod.fnAddrs[fn.name] = mod.code.size();
            mod.fnArity[fn.name] = (int)fn.params.size();
            scopes_.clear();
            nextSlot_ = 0;
            maxSlot_ = 0;
            pushScope();
            for (const auto& p : fn.params) {
                declareLocal(p.name);
            }
            compileBlock(fn.body, callPatchIndices, callPatchNames);
            emit(OpCode::PUSH_VOID);
            emit(OpCode::RET);
            popScope();
            mod.fnLocals[fn.name] = maxSlot_;
        }

        // Compile unit tests
        for (const auto& td : prog.tests) {
            BytecodeModule::TestEntry te;
            te.name = td.name;
            te.addr = mod.code.size();
            scopes_.clear();
            nextSlot_ = 0;
            maxSlot_ = 0;
            pushScope();
            compileBlock(td.body, callPatchIndices, callPatchNames);
            emit(OpCode::PUSH_VOID);
            emit(OpCode::RET);
            popScope();
            te.locals = maxSlot_;
            mod.tests.push_back(std::move(te));
        }

        for (size_t i = 0; i < callPatchIndices.size(); ++i) {
            const std::string& fnName = callPatchNames[i];
            Instruction& ins = mod.code[callPatchIndices[i]];
            ins.arg1 = (int64_t)mod.fnAddrs[fnName];
            ins.extra1 = (uint16_t)mod.fnArity[fnName];
            ins.extra2 = (uint16_t)std::max(mod.fnLocals[fnName], mod.fnArity[fnName]);
            ins.arg2 = (int64_t)ins.extra2;
        }

        // Entry bootstrap
        mod.code[bootJump].arg1 = (int64_t)mod.code.size();
        // Initialize globals inline for single-shot execution
        for (const auto& g : prog.globals) {
            compileExpr(g->init, callPatchIndices, callPatchNames);
            emit(OpCode::STORE_GLOBAL, mod.globalSlots[g->name], 0, "", "global " + g->name);
        }
        // Re-patch any newly emitted calls inside global initializers
        for (size_t i = 0; i < callPatchIndices.size(); ++i) {
            const std::string& fnName = callPatchNames[i];
            Instruction& ins = mod.code[callPatchIndices[i]];
            ins.arg1 = (int64_t)mod.fnAddrs[fnName];
            ins.extra1 = (uint16_t)mod.fnArity[fnName];
            ins.extra2 = (uint16_t)std::max(mod.fnLocals[fnName], mod.fnArity[fnName]);
            ins.arg2 = (int64_t)ins.extra2;
        }

        if (mod.fnAddrs.count("main")) {
            Instruction callMain{
                OpCode::CALL,
                (uint16_t)mod.fnArity["main"],
                (uint16_t)std::max(mod.fnLocals["main"], mod.fnArity["main"]),
                (int64_t)mod.fnAddrs["main"],
                (int64_t)mod.fnLocals["main"],
                "main",
                "call main()"
            };
            mod.code.push_back(std::move(callMain));
        } else {
            if (mod.fnAddrs.count("start")) {
                Instruction callStart{
                    OpCode::CALL,
                    (uint16_t)mod.fnArity["start"],
                    (uint16_t)std::max(mod.fnLocals["start"], mod.fnArity["start"]),
                    (int64_t)mod.fnAddrs["start"],
                    (int64_t)mod.fnLocals["start"],
                    "start",
                    "call start()"
                };
                mod.code.push_back(std::move(callStart));
                emit(OpCode::POP);
            }
            if (mod.fnAddrs.count("draw")) {
                Instruction callDraw{
                    OpCode::CALL,
                    (uint16_t)mod.fnArity["draw"],
                    (uint16_t)std::max(mod.fnLocals["draw"], mod.fnArity["draw"]),
                    (int64_t)mod.fnAddrs["draw"],
                    (int64_t)mod.fnLocals["draw"],
                    "draw",
                    "call draw()"
                };
                mod.code.push_back(std::move(callDraw));
                emit(OpCode::POP);
            }
        }
        emit(OpCode::HALT);
        return mod;
    }

private:
    BytecodeModule* mod_ = nullptr;
    std::vector<std::unordered_map<std::string, int>> scopes_;
    int nextSlot_ = 0;
    int maxSlot_ = 0;
    struct LoopCtx {
        std::vector<size_t> breakJumps;
        std::vector<size_t> continueJumps;
    };
    std::vector<LoopCtx> loopStack_;

    void pushScope() { scopes_.emplace_back(); }
    void popScope() { scopes_.pop_back(); }

    int declareLocal(const std::string& name) {
        int slot = nextSlot_++;
        if (nextSlot_ > maxSlot_) maxSlot_ = nextSlot_;
        scopes_.back()[name] = slot;
        return slot;
    }
    int resolveLocal(const std::string& name) const {
        for (auto it = scopes_.rbegin(); it != scopes_.rend(); ++it) {
            auto f = it->find(name);
            if (f != it->end()) return f->second;
        }
        return -1;
    }

    size_t emit(OpCode op, int64_t a1 = 0, int64_t a2 = 0, std::string sa = "", std::string cmt = "") {
        mod_->code.push_back({op, 0, 0, a1, a2, std::move(sa), std::move(cmt)});
        return mod_->code.size() - 1;
    }

    void compileBlock(const std::shared_ptr<BlockStmt>& blk,
                      std::vector<size_t>& cpIdx, std::vector<std::string>& cpNames) {
        pushScope();
        int savedNext = nextSlot_;
        for (const auto& s : blk->stmts) compileStmt(s, cpIdx, cpNames);
        nextSlot_ = savedNext;
        popScope();
    }

    void compileStmt(const StmtPtr& s, std::vector<size_t>& cpIdx, std::vector<std::string>& cpNames) {
        if (auto blk = std::dynamic_pointer_cast<BlockStmt>(s)) {
            compileBlock(blk, cpIdx, cpNames);
            return;
        }
        if (auto vd = std::dynamic_pointer_cast<VarDeclStmt>(s)) {
            compileExpr(vd->init, cpIdx, cpNames);
            int slot = declareLocal(vd->name);
            emit(OpCode::STORE_LOCAL, slot, 0, "", "let/mut " + vd->name);
            return;
        }
        if (auto as = std::dynamic_pointer_cast<AssignStmt>(s)) {
            auto applyCompound = [&](const std::string& op) {
                if (op == "+=") emit(OpCode::ADD);
                else if (op == "-=") emit(OpCode::SUB);
                else if (op == "*=") emit(OpCode::MUL);
                else if (op == "/=") emit(OpCode::DIV);
                else if (op == "%=") emit(OpCode::MOD);
            };
            if (auto v = std::dynamic_pointer_cast<VarExpr>(as->target)) {
                int slot = resolveLocal(v->name);
                if (slot >= 0) {
                    if (as->op != "=") {
                        emit(OpCode::LOAD_LOCAL, slot, 0, "", v->name);
                        compileExpr(as->value, cpIdx, cpNames);
                        applyCompound(as->op);
                    } else {
                        compileExpr(as->value, cpIdx, cpNames);
                    }
                    emit(OpCode::STORE_LOCAL, slot, 0, "", "assign " + v->name);
                } else {
                    int gslot = mod_->globalSlots[v->name];
                    if (as->op != "=") {
                        emit(OpCode::LOAD_GLOBAL, gslot, 0, "", v->name);
                        compileExpr(as->value, cpIdx, cpNames);
                        applyCompound(as->op);
                    } else {
                        compileExpr(as->value, cpIdx, cpNames);
                    }
                    emit(OpCode::STORE_GLOBAL, gslot, 0, "", "assign " + v->name);
                }
            } else if (auto idx = std::dynamic_pointer_cast<IndexExpr>(as->target)) {
                compileExpr(idx->target, cpIdx, cpNames);
                compileExpr(idx->index, cpIdx, cpNames);
                if (as->op != "=") {
                    compileExpr(idx->target, cpIdx, cpNames);
                    compileExpr(idx->index, cpIdx, cpNames);
                    emit(OpCode::ARRAY_GET);
                    compileExpr(as->value, cpIdx, cpNames);
                    applyCompound(as->op);
                } else {
                    compileExpr(as->value, cpIdx, cpNames);
                }
                emit(OpCode::ARRAY_SET);
            } else if (auto fld = std::dynamic_pointer_cast<FieldExpr>(as->target)) {
                int fidx = mod_->structFieldIndex[fld->target->inferredType.structName][fld->field];
                compileExpr(fld->target, cpIdx, cpNames);
                if (as->op != "=") {
                    compileExpr(fld->target, cpIdx, cpNames);
                    emit(OpCode::FIELD_GET, fidx, 0, "", "." + fld->field);
                    compileExpr(as->value, cpIdx, cpNames);
                    applyCompound(as->op);
                } else {
                    compileExpr(as->value, cpIdx, cpNames);
                }
                emit(OpCode::FIELD_SET, fidx, 0, "", "." + fld->field);
            }
            return;
        }
        if (auto es = std::dynamic_pointer_cast<ExprStmt>(s)) {
            compileExpr(es->expr, cpIdx, cpNames);
            emit(OpCode::POP);
            return;
        }
        if (auto ifs = std::dynamic_pointer_cast<IfStmt>(s)) {
            compileExpr(ifs->cond, cpIdx, cpNames);
            size_t jFalse = emit(OpCode::JMP_IF_FALSE, 0);
            compileBlock(ifs->thenBranch, cpIdx, cpNames);
            if (ifs->elseBranch) {
                size_t jEnd = emit(OpCode::JMP, 0);
                mod_->code[jFalse].arg1 = (int64_t)mod_->code.size();
                compileStmt(ifs->elseBranch, cpIdx, cpNames);
                mod_->code[jEnd].arg1 = (int64_t)mod_->code.size();
            } else {
                mod_->code[jFalse].arg1 = (int64_t)mod_->code.size();
            }
            return;
        }
        if (auto ms = std::dynamic_pointer_cast<MatchStmt>(s)) {
            pushScope();
            int savedNext = nextSlot_;
            int matchSlot = declareLocal("__match_" + std::to_string(mod_->code.size()));
            compileExpr(ms->target, cpIdx, cpNames);
            emit(OpCode::STORE_LOCAL, matchSlot, 0, "", "match target");
            std::vector<size_t> endJumps;
            for (const auto& arm : ms->arms) {
                if (arm.isDefault) {
                    compileBlock(arm.body, cpIdx, cpNames);
                    endJumps.push_back(emit(OpCode::JMP, 0));
                } else {
                    std::vector<size_t> matchJumps;
                    for (const auto& pat : arm.patterns) {
                        emit(OpCode::LOAD_LOCAL, matchSlot);
                        compileExpr(pat, cpIdx, cpNames);
                        emit(OpCode::EQ);
                        matchJumps.push_back(emit(OpCode::JMP_IF_TRUE, 0));
                    }
                    size_t skipArm = emit(OpCode::JMP, 0);
                    size_t bodyStart = mod_->code.size();
                    for (size_t mj : matchJumps) mod_->code[mj].arg1 = (int64_t)bodyStart;
                    compileBlock(arm.body, cpIdx, cpNames);
                    endJumps.push_back(emit(OpCode::JMP, 0));
                    mod_->code[skipArm].arg1 = (int64_t)mod_->code.size();
                }
            }
            size_t afterMatch = mod_->code.size();
            for (size_t ej : endJumps) mod_->code[ej].arg1 = (int64_t)afterMatch;
            nextSlot_ = savedNext;
            popScope();
            return;
        }
        if (auto ws = std::dynamic_pointer_cast<WhileStmt>(s)) {
            size_t loopStart = mod_->code.size();
            compileExpr(ws->cond, cpIdx, cpNames);
            size_t exitJump = emit(OpCode::JMP_IF_FALSE, 0);
            loopStack_.push_back({});
            compileBlock(ws->body, cpIdx, cpNames);
            for (size_t cj : loopStack_.back().continueJumps) {
                mod_->code[cj].arg1 = (int64_t)loopStart;
            }
            emit(OpCode::JMP, (int64_t)loopStart);
            size_t afterLoop = mod_->code.size();
            mod_->code[exitJump].arg1 = (int64_t)afterLoop;
            for (size_t bj : loopStack_.back().breakJumps) {
                mod_->code[bj].arg1 = (int64_t)afterLoop;
            }
            loopStack_.pop_back();
            return;
        }
        if (auto fr = std::dynamic_pointer_cast<ForRangeStmt>(s)) {
            pushScope();
            int savedNext = nextSlot_;
            int varSlot = declareLocal(fr->varName);
            int endSlot = declareLocal("__end_" + fr->varName);
            compileExpr(fr->start, cpIdx, cpNames);
            emit(OpCode::STORE_LOCAL, varSlot, 0, "", "for " + fr->varName);
            compileExpr(fr->end, cpIdx, cpNames);
            emit(OpCode::STORE_LOCAL, endSlot, 0, "", "range end");

            size_t condAddr = mod_->code.size();
            emit(OpCode::LOAD_LOCAL, varSlot);
            emit(OpCode::LOAD_LOCAL, endSlot);
            emit(fr->inclusive ? OpCode::LTE : OpCode::LT);
            size_t exitJump = emit(OpCode::JMP_IF_FALSE, 0);

            loopStack_.push_back({});
            compileBlock(fr->body, cpIdx, cpNames);
            size_t stepAddr = mod_->code.size();
            for (size_t cj : loopStack_.back().continueJumps) {
                mod_->code[cj].arg1 = (int64_t)stepAddr;
            }
            emit(OpCode::LOAD_LOCAL, varSlot);
            emit(OpCode::PUSH_INT, 1);
            emit(OpCode::ADD);
            emit(OpCode::STORE_LOCAL, varSlot);
            emit(OpCode::JMP, (int64_t)condAddr);

            size_t afterLoop = mod_->code.size();
            mod_->code[exitJump].arg1 = (int64_t)afterLoop;
            for (size_t bj : loopStack_.back().breakJumps) {
                mod_->code[bj].arg1 = (int64_t)afterLoop;
            }
            loopStack_.pop_back();
            nextSlot_ = savedNext;
            popScope();
            return;
        }
        if (auto fi = std::dynamic_pointer_cast<ForInStmt>(s)) {
            pushScope();
            int savedNext = nextSlot_;
            int arrSlot = declareLocal("__arr_" + fi->varName);
            int idxSlot = declareLocal("__idx_" + fi->varName);
            int lenSlot = declareLocal("__len_" + fi->varName);
            int elemSlot = declareLocal(fi->varName);

            compileExpr(fi->iterable, cpIdx, cpNames);
            emit(OpCode::STORE_LOCAL, arrSlot, 0, "", "for-in arr");
            emit(OpCode::PUSH_INT, 0);
            emit(OpCode::STORE_LOCAL, idxSlot, 0, "", "for-in idx");
            emit(OpCode::LOAD_LOCAL, arrSlot);
            emit(OpCode::ARRAY_LEN);
            emit(OpCode::STORE_LOCAL, lenSlot, 0, "", "for-in len");

            size_t condAddr = mod_->code.size();
            emit(OpCode::LOAD_LOCAL, idxSlot);
            emit(OpCode::LOAD_LOCAL, lenSlot);
            emit(OpCode::LT);
            size_t exitJump = emit(OpCode::JMP_IF_FALSE, 0);

            emit(OpCode::LOAD_LOCAL, arrSlot);
            emit(OpCode::LOAD_LOCAL, idxSlot);
            emit(OpCode::ARRAY_GET);
            emit(OpCode::STORE_LOCAL, elemSlot, 0, "", "for-in " + fi->varName);

            loopStack_.push_back({});
            compileBlock(fi->body, cpIdx, cpNames);
            size_t stepAddr = mod_->code.size();
            for (size_t cj : loopStack_.back().continueJumps) {
                mod_->code[cj].arg1 = (int64_t)stepAddr;
            }
            emit(OpCode::LOAD_LOCAL, idxSlot);
            emit(OpCode::PUSH_INT, 1);
            emit(OpCode::ADD);
            emit(OpCode::STORE_LOCAL, idxSlot);
            emit(OpCode::JMP, (int64_t)condAddr);

            size_t afterLoop = mod_->code.size();
            mod_->code[exitJump].arg1 = (int64_t)afterLoop;
            for (size_t bj : loopStack_.back().breakJumps) {
                mod_->code[bj].arg1 = (int64_t)afterLoop;
            }
            loopStack_.pop_back();
            nextSlot_ = savedNext;
            popScope();
            return;
        }
        if (auto rs = std::dynamic_pointer_cast<ReturnStmt>(s)) {
            if (rs->value) compileExpr(rs->value, cpIdx, cpNames);
            else emit(OpCode::PUSH_VOID);
            emit(OpCode::RET);
            return;
        }
        if (std::dynamic_pointer_cast<BreakStmt>(s)) {
            loopStack_.back().breakJumps.push_back(emit(OpCode::JMP, 0, 0, "", "break"));
            return;
        }
        if (std::dynamic_pointer_cast<ContinueStmt>(s)) {
            loopStack_.back().continueJumps.push_back(emit(OpCode::JMP, 0, 0, "", "continue"));
            return;
        }
    }

    void compileExpr(const ExprPtr& e, std::vector<size_t>& cpIdx, std::vector<std::string>& cpNames) {
        if (auto iv = std::dynamic_pointer_cast<IntExpr>(e)) {
            emit(OpCode::PUSH_INT, iv->value);
            return;
        }
        if (auto fv = std::dynamic_pointer_cast<FloatExpr>(e)) {
            int64_t bits = 0;
            std::memcpy(&bits, &fv->value, sizeof(double));
            emit(OpCode::PUSH_FLOAT, bits, 0, std::to_string(fv->value));
            return;
        }
        if (auto bv = std::dynamic_pointer_cast<BoolExpr>(e)) {
            emit(OpCode::PUSH_BOOL, bv->value ? 1 : 0);
            return;
        }
        if (auto sv = std::dynamic_pointer_cast<StrExpr>(e)) {
            emit(OpCode::PUSH_STR, 0, 0, sv->value);
            return;
        }
        if (auto v = std::dynamic_pointer_cast<VarExpr>(e)) {
            int slot = resolveLocal(v->name);
            if (slot >= 0) emit(OpCode::LOAD_LOCAL, slot, 0, "", v->name);
            else emit(OpCode::LOAD_GLOBAL, mod_->globalSlots[v->name], 0, "", v->name);
            return;
        }
        if (auto u = std::dynamic_pointer_cast<UnaryExpr>(e)) {
            compileExpr(u->operand, cpIdx, cpNames);
            emit(u->op == "-" ? OpCode::NEG : OpCode::NOT);
            return;
        }
        if (auto b = std::dynamic_pointer_cast<BinaryExpr>(e)) {
            if (b->op == "&&") {
                compileExpr(b->left, cpIdx, cpNames);
                emit(OpCode::DUP);
                size_t jf = emit(OpCode::JMP_IF_FALSE, 0);
                emit(OpCode::POP);
                compileExpr(b->right, cpIdx, cpNames);
                mod_->code[jf].arg1 = (int64_t)mod_->code.size();
                return;
            }
            if (b->op == "||") {
                compileExpr(b->left, cpIdx, cpNames);
                emit(OpCode::DUP);
                size_t jt = emit(OpCode::JMP_IF_TRUE, 0);
                emit(OpCode::POP);
                compileExpr(b->right, cpIdx, cpNames);
                mod_->code[jt].arg1 = (int64_t)mod_->code.size();
                return;
            }
            compileExpr(b->left, cpIdx, cpNames);
            compileExpr(b->right, cpIdx, cpNames);
            if (b->op == "+") emit(OpCode::ADD);
            else if (b->op == "-") emit(OpCode::SUB);
            else if (b->op == "*") emit(OpCode::MUL);
            else if (b->op == "/") emit(OpCode::DIV);
            else if (b->op == "%") emit(OpCode::MOD);
            else if (b->op == "==") emit(OpCode::EQ);
            else if (b->op == "!=") emit(OpCode::NEQ);
            else if (b->op == "<") emit(OpCode::LT);
            else if (b->op == "<=") emit(OpCode::LTE);
            else if (b->op == ">") emit(OpCode::GT);
            else if (b->op == ">=") emit(OpCode::GTE);
            return;
        }
        if (auto al = std::dynamic_pointer_cast<ArrayLitExpr>(e)) {
            for (const auto& el : al->elements) compileExpr(el, cpIdx, cpNames);
            emit(OpCode::MAKE_ARRAY, (int64_t)al->elements.size());
            return;
        }
        if (auto idx = std::dynamic_pointer_cast<IndexExpr>(e)) {
            compileExpr(idx->target, cpIdx, cpNames);
            compileExpr(idx->index, cpIdx, cpNames);
            emit(OpCode::ARRAY_GET);
            return;
        }
        if (auto fld = std::dynamic_pointer_cast<FieldExpr>(e)) {
            int fidx = mod_->structFieldIndex[fld->target->inferredType.structName][fld->field];
            compileExpr(fld->target, cpIdx, cpNames);
            emit(OpCode::FIELD_GET, fidx, 0, "", "." + fld->field);
            return;
        }
        if (auto sl = std::dynamic_pointer_cast<StructLitExpr>(e)) {
            const auto& fMap = mod_->structFieldIndex[sl->structName];
            std::vector<ExprPtr> ordered(fMap.size());
            for (const auto& f : sl->fields) ordered[fMap.at(f.name)] = f.value;
            for (const auto& fe : ordered) compileExpr(fe, cpIdx, cpNames);
            emit(OpCode::MAKE_STRUCT, (int64_t)ordered.size(), 0, sl->structName);
            return;
        }
        if (auto call = std::dynamic_pointer_cast<CallExpr>(e)) {
            for (const auto& a : call->args) compileExpr(a, cpIdx, cpNames);
            BuiltinId bid = resolveBuiltinId(call->callee);
            if (bid != BuiltinId::Unknown) {
                Instruction ins{
                    OpCode::CALL_BUILTIN,
                    (uint16_t)bid,
                    0,
                    (int64_t)call->args.size(),
                    0,
                    call->callee,
                    "builtin " + call->callee
                };
                mod_->code.push_back(std::move(ins));
            } else {
                size_t idx = emit(OpCode::CALL, 0, 0, call->callee, "call " + call->callee);
                cpIdx.push_back(idx);
                cpNames.push_back(call->callee);
            }
            return;
        }
    }
};

// Fast 16-byte POD Value for high-speed VM execution (zero atomic refcounting)
struct FastVal {
    enum class Tag : uint8_t { Void, Int, Float, Bool, Str, Arr, Struct } tag = Tag::Void;
    union {
        int64_t i;
        double d;
        bool b;
        uint32_t handle;
    };
    FastVal() : tag(Tag::Void), i(0) {}
    static FastVal makeVoid() { return FastVal(); }
    static FastVal makeInt(int64_t v) { FastVal f; f.tag = Tag::Int; f.i = v; return f; }
    static FastVal makeFloat(double v) { FastVal f; f.tag = Tag::Float; f.d = v; return f; }
    static FastVal makeBool(bool v) { FastVal f; f.tag = Tag::Bool; f.b = v; return f; }
    static FastVal makeStr(uint32_t h) { FastVal f; f.tag = Tag::Str; f.handle = h; return f; }
    static FastVal makeArr(uint32_t h) { FastVal f; f.tag = Tag::Arr; f.handle = h; return f; }
    static FastVal makeStruct(uint32_t h) { FastVal f; f.tag = Tag::Struct; f.handle = h; return f; }
};

struct DrawCmd {
    std::string kind; // "clear" | "rect" | "circle" | "line" | "text"
    int64_t a = 0, b = 0, c = 0, d = 0;
    int64_t r = 0, g = 0, bl = 0;
    std::string text;
};

struct VMHeapStruct {
    std::string name;
    std::vector<FastVal> fields;
};

class VeloVM {
public:
    uint64_t stepsExecuted = 0;
    int64_t canvasW = 400;
    int64_t canvasH = 400;
    bool hasCanvas = false;
    std::vector<DrawCmd> drawCmds;

    VeloVM() : rng_(std::random_device{}()) {
        locals_.resize(512, FastVal::makeVoid());
    }

    std::string run(const BytecodeModule& mod, std::vector<Diagnostic>& diags) {
        stepsExecuted = 0;
        drawCmds.clear();
        hasCanvas = false;
        globals_.assign((size_t)std::max(1, mod.globalCount), FastVal::makeVoid());
        startTime_ = std::chrono::steady_clock::now();
        return executeFrom(mod, 0, diags, false, false);
    }

    std::string initGame(const BytecodeModule& mod, std::vector<Diagnostic>& diags) {
        stepsExecuted = 0;
        drawCmds.clear();
        hasCanvas = false;
        strPool_.clear();
        arrPool_.clear();
        structPool_.clear();
        globals_.assign((size_t)std::max(1, mod.globalCount), FastVal::makeVoid());
        startTime_ = std::chrono::steady_clock::now();

        std::ostringstream out;
        if (mod.globalCount > 0) {
            out << executeFrom(mod, mod.initGlobalsAddr, diags, false, false);
            if (!diags.empty()) return out.str();
        }
        if (mod.fnAddrs.count("start")) {
            out << callFunction(mod, "start", {}, diags);
            if (!diags.empty()) return out.str();
        }
        if (mod.fnAddrs.count("draw")) {
            out << callFunction(mod, "draw", {}, diags);
        }
        return out.str();
    }

    std::string tickGame(const BytecodeModule& mod, const std::string& key, std::vector<Diagnostic>& diags) {
        drawCmds.clear();
        stepsExecuted = 0;
        std::ostringstream out;
        if (mod.fnAddrs.count("update")) {
            uint32_t kh = allocStr(key);
            out << callFunction(mod, "update", {FastVal::makeStr(kh)}, diags);
            if (!diags.empty()) return out.str();
        }
        if (mod.fnAddrs.count("draw")) {
            out << callFunction(mod, "draw", {}, diags);
        }
        // Keep heap compact during long-running 60fps game sessions
        if (strPool_.size() > 8192 || arrPool_.size() > 4096 || structPool_.size() > 4096) {
            collectGarbage();
        }
        return out.str();
    }

    struct TestResult {
        std::string name;
        bool passed = true;
        int64_t durationUs = 0;
        std::string error;
        std::string output;
    };

    std::vector<TestResult> runTests(const BytecodeModule& mod) {
        std::vector<TestResult> results;
        for (const auto& t : mod.tests) {
            TestResult tr;
            tr.name = t.name;
            std::vector<Diagnostic> diags;
            drawCmds.clear();
            stepsExecuted = 0;
            globals_.assign((size_t)std::max(1, mod.globalCount), FastVal::makeVoid());
            if ((size_t)t.locals >= locals_.size()) {
                locals_.resize((size_t)t.locals + 64, FastVal::makeVoid());
            }
            auto s0 = std::chrono::steady_clock::now();
            if (mod.globalCount > 0) {
                executeFrom(mod, mod.initGlobalsAddr, diags, false, false);
            }
            if (diags.empty()) {
                tr.output = executeFrom(mod, t.addr, diags, false, true, (size_t)t.locals);
            }
            auto s1 = std::chrono::steady_clock::now();
            tr.durationUs = std::chrono::duration_cast<std::chrono::microseconds>(s1 - s0).count();
            tr.passed = diags.empty();
            if (!diags.empty()) tr.error = diags[0].message;
            results.push_back(std::move(tr));
        }
        return results;
    }

private:
    struct Frame {
        size_t returnIp;
        size_t baseSlot;
        size_t slotCount;
    };

    std::vector<std::string> strPool_;
    std::vector<std::vector<FastVal>> arrPool_;
    std::vector<VMHeapStruct> structPool_;
    std::vector<FastVal> globals_;
    std::vector<FastVal> locals_;
    std::mt19937_64 rng_;
    std::chrono::steady_clock::time_point startTime_;

    uint32_t allocStr(std::string s) {
        strPool_.push_back(std::move(s));
        return (uint32_t)(strPool_.size() - 1);
    }
    uint32_t allocArr(std::vector<FastVal> a) {
        arrPool_.push_back(std::move(a));
        return (uint32_t)(arrPool_.size() - 1);
    }
    uint32_t allocStruct(VMHeapStruct st) {
        structPool_.push_back(std::move(st));
        return (uint32_t)(structPool_.size() - 1);
    }

    void collectGarbage() {
        std::vector<bool> markStr(strPool_.size(), false);
        std::vector<bool> markArr(arrPool_.size(), false);
        std::vector<bool> markStruct(structPool_.size(), false);

        std::vector<FastVal> work = globals_;
        while (!work.empty()) {
            FastVal v = work.back();
            work.pop_back();
            if (v.tag == FastVal::Tag::Str && v.handle < markStr.size()) {
                markStr[v.handle] = true;
            } else if (v.tag == FastVal::Tag::Arr && v.handle < markArr.size() && !markArr[v.handle]) {
                markArr[v.handle] = true;
                for (const auto& el : arrPool_[v.handle]) work.push_back(el);
            } else if (v.tag == FastVal::Tag::Struct && v.handle < markStruct.size() && !markStruct[v.handle]) {
                markStruct[v.handle] = true;
                for (const auto& fl : structPool_[v.handle].fields) work.push_back(fl);
            }
        }
        // Release dead payloads in-place while keeping live handles valid
        for (size_t i = 0; i < strPool_.size(); ++i) if (!markStr[i]) std::string().swap(strPool_[i]);
        for (size_t i = 0; i < arrPool_.size(); ++i) if (!markArr[i]) std::vector<FastVal>().swap(arrPool_[i]);
        for (size_t i = 0; i < structPool_.size(); ++i) if (!markStruct[i]) std::vector<FastVal>().swap(structPool_[i].fields);
    }

    std::string valToStr(const FastVal& v) const {
        switch (v.tag) {
            case FastVal::Tag::Void: return "void";
            case FastVal::Tag::Int: return std::to_string(v.i);
            case FastVal::Tag::Float: {
                std::ostringstream oss;
                oss << std::setprecision(12) << v.d;
                return oss.str();
            }
            case FastVal::Tag::Bool: return v.b ? "true" : "false";
            case FastVal::Tag::Str: return strPool_[v.handle];
            case FastVal::Tag::Arr: {
                const auto& arr = arrPool_[v.handle];
                std::string out = "[";
                for (size_t i = 0; i < arr.size(); ++i) {
                    if (i > 0) out += ", ";
                    out += valToStr(arr[i]);
                }
                return out + "]";
            }
            case FastVal::Tag::Struct: {
                const auto& st = structPool_[v.handle];
                std::string out = st.name + " { ";
                for (size_t i = 0; i < st.fields.size(); ++i) {
                    if (i > 0) out += ", ";
                    out += valToStr(st.fields[i]);
                }
                return out + " }";
            }
        }
        return "";
    }

    bool valEquals(const FastVal& a, const FastVal& b) const {
        if (a.tag != b.tag) return false;
        switch (a.tag) {
            case FastVal::Tag::Void: return true;
            case FastVal::Tag::Int: return a.i == b.i;
            case FastVal::Tag::Float: return a.d == b.d;
            case FastVal::Tag::Bool: return a.b == b.b;
            case FastVal::Tag::Str: return strPool_[a.handle] == strPool_[b.handle];
            default: return a.handle == b.handle;
        }
    }

    std::string callFunction(const BytecodeModule& mod, const std::string& fnName,
                             const std::vector<FastVal>& args, std::vector<Diagnostic>& diags) {
        size_t addr = mod.fnAddrs.at(fnName);
        size_t arity = (size_t)mod.fnArity.at(fnName);
        size_t slots = std::max(arity, (size_t)mod.fnLocals.at(fnName));
        if (slots >= locals_.size()) locals_.resize(slots + 64, FastVal::makeVoid());
        for (size_t i = 0; i < args.size() && i < arity; ++i) locals_[i] = args[i];
        return executeFrom(mod, addr, diags, false, true, slots);
    }

    std::string executeFrom(const BytecodeModule& mod, size_t startIp,
                            std::vector<Diagnostic>& diags, bool haltAtTop,
                            bool pushSentinelFrame = false,
                            size_t initialFrameSlots = 0) {
        std::ostringstream out;
        std::vector<FastVal> stack;
        stack.reserve(512);
        std::vector<Frame> frames;
        frames.reserve(64);
        if (!haltAtTop && pushSentinelFrame) {
            frames.push_back({mod.code.size(), 0, initialFrameSlots});
        }

        size_t ip = startIp;
        const Instruction* codePtr = mod.code.data();
        const size_t codeSize = mod.code.size();
        const uint64_t MAX_STEPS = 40000000ULL;
        const size_t MAX_FRAMES = 512;

        auto runtimeErr = [&](const std::string& msg) {
            diags.push_back({"error", 0, 0, "Runtime error: " + msg, ""});
        };

        while (ip < codeSize) {
            if (++stepsExecuted > MAX_STEPS) {
                runtimeErr("VM execution step limit exceeded");
                break;
            }
            const Instruction& ins = codePtr[ip++];
            switch (ins.op) {
                case OpCode::PUSH_INT: stack.push_back(FastVal::makeInt(ins.arg1)); break;
                case OpCode::PUSH_FLOAT: {
                    double d = 0;
                    std::memcpy(&d, &ins.arg1, sizeof(double));
                    stack.push_back(FastVal::makeFloat(d));
                    break;
                }
                case OpCode::PUSH_BOOL: stack.push_back(FastVal::makeBool(ins.arg1 != 0)); break;
                case OpCode::PUSH_STR: stack.push_back(FastVal::makeStr(allocStr(ins.strArg))); break;
                case OpCode::PUSH_VOID: stack.push_back(FastVal::makeVoid()); break;
                case OpCode::POP: stack.pop_back(); break;
                case OpCode::DUP: stack.push_back(stack.back()); break;
                case OpCode::LOAD_LOCAL: {
                    size_t base = frames.empty() ? 0 : frames.back().baseSlot;
                    stack.push_back(locals_[base + (size_t)ins.arg1]);
                    break;
                }
                case OpCode::STORE_LOCAL: {
                    size_t base = frames.empty() ? 0 : frames.back().baseSlot;
                    locals_[base + (size_t)ins.arg1] = stack.back();
                    stack.pop_back();
                    break;
                }
                case OpCode::LOAD_GLOBAL:
                    stack.push_back(globals_[(size_t)ins.arg1]);
                    break;
                case OpCode::STORE_GLOBAL:
                    globals_[(size_t)ins.arg1] = stack.back();
                    stack.pop_back();
                    break;
                case OpCode::ADD: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal& a = stack.back();
                    if (a.tag == FastVal::Tag::Int) a.i += b.i;
                    else if (a.tag == FastVal::Tag::Float) a.d += b.d;
                    else a.handle = allocStr(strPool_[a.handle] + strPool_[b.handle]);
                    break;
                }
                case OpCode::SUB: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal& a = stack.back();
                    if (a.tag == FastVal::Tag::Int) a.i -= b.i;
                    else a.d -= b.d;
                    break;
                }
                case OpCode::MUL: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal& a = stack.back();
                    if (a.tag == FastVal::Tag::Int) a.i *= b.i;
                    else a.d *= b.d;
                    break;
                }
                case OpCode::DIV: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal& a = stack.back();
                    if (a.tag == FastVal::Tag::Int) {
                        if (b.i == 0) { runtimeErr("Integer division by zero"); return out.str(); }
                        a.i /= b.i;
                    } else {
                        a.d /= b.d;
                    }
                    break;
                }
                case OpCode::MOD: {
                    int64_t b = stack.back().i; stack.pop_back();
                    if (b == 0) { runtimeErr("Modulo by zero"); return out.str(); }
                    stack.back().i %= b;
                    break;
                }
                case OpCode::NEG: {
                    FastVal& a = stack.back();
                    if (a.tag == FastVal::Tag::Int) a.i = -a.i;
                    else a.d = -a.d;
                    break;
                }
                case OpCode::NOT: stack.back().b = !stack.back().b; break;
                case OpCode::EQ: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal a = stack.back(); stack.pop_back();
                    stack.push_back(FastVal::makeBool(valEquals(a, b)));
                    break;
                }
                case OpCode::NEQ: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal a = stack.back(); stack.pop_back();
                    stack.push_back(FastVal::makeBool(!valEquals(a, b)));
                    break;
                }
                case OpCode::LT: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal a = stack.back(); stack.pop_back();
                    bool r = (a.tag == FastVal::Tag::Int) ? (a.i < b.i)
                           : (a.tag == FastVal::Tag::Float) ? (a.d < b.d)
                           : (strPool_[a.handle] < strPool_[b.handle]);
                    stack.push_back(FastVal::makeBool(r));
                    break;
                }
                case OpCode::LTE: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal a = stack.back(); stack.pop_back();
                    bool r = (a.tag == FastVal::Tag::Int) ? (a.i <= b.i)
                           : (a.tag == FastVal::Tag::Float) ? (a.d <= b.d)
                           : (strPool_[a.handle] <= strPool_[b.handle]);
                    stack.push_back(FastVal::makeBool(r));
                    break;
                }
                case OpCode::GT: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal a = stack.back(); stack.pop_back();
                    bool r = (a.tag == FastVal::Tag::Int) ? (a.i > b.i)
                           : (a.tag == FastVal::Tag::Float) ? (a.d > b.d)
                           : (strPool_[a.handle] > strPool_[b.handle]);
                    stack.push_back(FastVal::makeBool(r));
                    break;
                }
                case OpCode::GTE: {
                    FastVal b = stack.back(); stack.pop_back();
                    FastVal a = stack.back(); stack.pop_back();
                    bool r = (a.tag == FastVal::Tag::Int) ? (a.i >= b.i)
                           : (a.tag == FastVal::Tag::Float) ? (a.d >= b.d)
                           : (strPool_[a.handle] >= strPool_[b.handle]);
                    stack.push_back(FastVal::makeBool(r));
                    break;
                }
                case OpCode::JMP: ip = (size_t)ins.arg1; break;
                case OpCode::JMP_IF_FALSE: {
                    bool cond = stack.back().b; stack.pop_back();
                    if (!cond) ip = (size_t)ins.arg1;
                    break;
                }
                case OpCode::JMP_IF_TRUE: {
                    bool cond = stack.back().b; stack.pop_back();
                    if (cond) ip = (size_t)ins.arg1;
                    break;
                }
                case OpCode::MAKE_ARRAY: {
                    size_t n = (size_t)ins.arg1;
                    std::vector<FastVal> data(n);
                    for (size_t i = n; i > 0; --i) {
                        data[i - 1] = stack.back();
                        stack.pop_back();
                    }
                    stack.push_back(FastVal::makeArr(allocArr(std::move(data))));
                    break;
                }
                case OpCode::ARRAY_GET: {
                    int64_t idx = stack.back().i; stack.pop_back();
                    uint32_t ah = stack.back().handle; stack.pop_back();
                    const auto& data = arrPool_[ah];
                    if (idx < 0 || (size_t)idx >= data.size()) {
                        runtimeErr("Array index " + std::to_string(idx) + " out of bounds (len=" + std::to_string(data.size()) + ")");
                        return out.str();
                    }
                    stack.push_back(data[(size_t)idx]);
                    break;
                }
                case OpCode::ARRAY_SET: {
                    FastVal val = stack.back(); stack.pop_back();
                    int64_t idx = stack.back().i; stack.pop_back();
                    uint32_t ah = stack.back().handle; stack.pop_back();
                    auto& data = arrPool_[ah];
                    if (idx < 0 || (size_t)idx >= data.size()) {
                        runtimeErr("Array index " + std::to_string(idx) + " out of bounds (len=" + std::to_string(data.size()) + ")");
                        return out.str();
                    }
                    data[(size_t)idx] = val;
                    break;
                }
                case OpCode::ARRAY_LEN: {
                    uint32_t ah = stack.back().handle; stack.pop_back();
                    stack.push_back(FastVal::makeInt((int64_t)arrPool_[ah].size()));
                    break;
                }
                case OpCode::MAKE_STRUCT: {
                    size_t n = (size_t)ins.arg1;
                    VMHeapStruct st;
                    st.name = ins.strArg;
                    st.fields.resize(n);
                    for (size_t i = n; i > 0; --i) {
                        st.fields[i - 1] = stack.back();
                        stack.pop_back();
                    }
                    stack.push_back(FastVal::makeStruct(allocStruct(std::move(st))));
                    break;
                }
                case OpCode::FIELD_GET: {
                    uint32_t sh = stack.back().handle; stack.pop_back();
                    stack.push_back(structPool_[sh].fields[(size_t)ins.arg1]);
                    break;
                }
                case OpCode::FIELD_SET: {
                    FastVal val = stack.back(); stack.pop_back();
                    uint32_t sh = stack.back().handle; stack.pop_back();
                    structPool_[sh].fields[(size_t)ins.arg1] = val;
                    break;
                }
                case OpCode::CALL: {
                    if (frames.size() >= MAX_FRAMES) {
                        runtimeErr("Call stack overflow (max depth 512)");
                        return out.str();
                    }
                    size_t arity = ins.extra1;
                    size_t slotCount = ins.extra2;
                    size_t newBase = frames.empty() ? 0 : (frames.back().baseSlot + frames.back().slotCount);
                    if (newBase + slotCount >= locals_.size()) {
                        locals_.resize((newBase + slotCount) * 2 + 64, FastVal::makeVoid());
                    }
                    for (size_t i = arity; i > 0; --i) {
                        locals_[newBase + i - 1] = stack.back();
                        stack.pop_back();
                    }
                    frames.push_back({ip, newBase, slotCount});
                    ip = (size_t)ins.arg1;
                    break;
                }
                case OpCode::CALL_BUILTIN: {
                    size_t argc = (size_t)ins.arg1;
                    BuiltinId bid = (BuiltinId)ins.extra1;
                    switch (bid) {
                        case BuiltinId::Print:
                        case BuiltinId::Println: {
                            size_t base = stack.size() - argc;
                            for (size_t i = 0; i < argc; ++i) {
                                if (i > 0) out << " ";
                                out << valToStr(stack[base + i]);
                            }
                            stack.resize(base);
                            if (bid == BuiltinId::Println) out << "\n";
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::Len: {
                            FastVal v = stack.back(); stack.pop_back();
                            if (v.tag == FastVal::Tag::Str) stack.push_back(FastVal::makeInt((int64_t)strPool_[v.handle].size()));
                            else stack.push_back(FastVal::makeInt((int64_t)arrPool_[v.handle].size()));
                            break;
                        }
                        case BuiltinId::Push: {
                            FastVal val = stack.back(); stack.pop_back();
                            uint32_t ah = stack.back().handle; stack.pop_back();
                            arrPool_[ah].push_back(val);
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::Pop: {
                            uint32_t ah = stack.back().handle; stack.pop_back();
                            auto& vec = arrPool_[ah];
                            if (vec.empty()) { runtimeErr("Cannot pop from empty array"); return out.str(); }
                            FastVal val = vec.back();
                            vec.pop_back();
                            stack.push_back(val);
                            break;
                        }
                        case BuiltinId::Insert: {
                            FastVal val = stack.back(); stack.pop_back();
                            int64_t idx = stack.back().i; stack.pop_back();
                            uint32_t ah = stack.back().handle; stack.pop_back();
                            auto& vec = arrPool_[ah];
                            if (idx < 0 || (size_t)idx > vec.size()) { runtimeErr("insert index out of bounds"); return out.str(); }
                            vec.insert(vec.begin() + idx, val);
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::RemoveAt: {
                            int64_t idx = stack.back().i; stack.pop_back();
                            uint32_t ah = stack.back().handle; stack.pop_back();
                            auto& vec = arrPool_[ah];
                            if (idx < 0 || (size_t)idx >= vec.size()) { runtimeErr("remove_at index out of bounds"); return out.str(); }
                            FastVal val = vec[(size_t)idx];
                            vec.erase(vec.begin() + idx);
                            stack.push_back(val);
                            break;
                        }
                        case BuiltinId::Clear: {
                            uint32_t ah = stack.back().handle; stack.pop_back();
                            arrPool_[ah].clear();
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::Contains: {
                            FastVal needle = stack.back(); stack.pop_back();
                            FastVal hay = stack.back(); stack.pop_back();
                            bool found = false;
                            if (hay.tag == FastVal::Tag::Str) {
                                found = strPool_[hay.handle].find(strPool_[needle.handle]) != std::string::npos;
                            } else {
                                for (const auto& el : arrPool_[hay.handle]) {
                                    if (valEquals(el, needle)) { found = true; break; }
                                }
                            }
                            stack.push_back(FastVal::makeBool(found));
                            break;
                        }
                        case BuiltinId::StrAt: {
                            int64_t idx = stack.back().i; stack.pop_back();
                            uint32_t sh = stack.back().handle; stack.pop_back();
                            const auto& s = strPool_[sh];
                            if (idx < 0 || (size_t)idx >= s.size()) { runtimeErr("str_at index out of bounds"); return out.str(); }
                            stack.push_back(FastVal::makeStr(allocStr(std::string(1, s[(size_t)idx]))));
                            break;
                        }
                        case BuiltinId::Substr: {
                            int64_t count = stack.back().i; stack.pop_back();
                            int64_t start = stack.back().i; stack.pop_back();
                            uint32_t sh = stack.back().handle; stack.pop_back();
                            const auto& s = strPool_[sh];
                            if (start < 0) start = 0;
                            if (count < 0) count = 0;
                            if ((size_t)start >= s.size()) stack.push_back(FastVal::makeStr(allocStr("")));
                            else stack.push_back(FastVal::makeStr(allocStr(s.substr((size_t)start, (size_t)count))));
                            break;
                        }
                        case BuiltinId::ToStr: {
                            FastVal v = stack.back(); stack.pop_back();
                            stack.push_back(FastVal::makeStr(allocStr(valToStr(v))));
                            break;
                        }
                        case BuiltinId::ToF64: {
                            FastVal v = stack.back(); stack.pop_back();
                            if (v.tag == FastVal::Tag::Int) stack.push_back(FastVal::makeFloat((double)v.i));
                            else if (v.tag == FastVal::Tag::Str) {
                                try { stack.push_back(FastVal::makeFloat(std::stod(strPool_[v.handle]))); }
                                catch (...) { stack.push_back(FastVal::makeFloat(0.0)); }
                            } else stack.push_back(FastVal::makeFloat(v.d));
                            break;
                        }
                        case BuiltinId::ToI64: {
                            FastVal v = stack.back(); stack.pop_back();
                            if (v.tag == FastVal::Tag::Float) stack.push_back(FastVal::makeInt((int64_t)v.d));
                            else if (v.tag == FastVal::Tag::Bool) stack.push_back(FastVal::makeInt(v.b ? 1 : 0));
                            else if (v.tag == FastVal::Tag::Str) {
                                try { stack.push_back(FastVal::makeInt(std::stoll(strPool_[v.handle]))); }
                                catch (...) { stack.push_back(FastVal::makeInt(0)); }
                            } else stack.push_back(FastVal::makeInt(v.i));
                            break;
                        }
                        case BuiltinId::Sqrt: stack.back().d = std::sqrt(stack.back().d); break;
                        case BuiltinId::Pow: {
                            double b = stack.back().d; stack.pop_back();
                            stack.back().d = std::pow(stack.back().d, b);
                            break;
                        }
                        case BuiltinId::Sin: stack.back().d = std::sin(stack.back().d); break;
                        case BuiltinId::Cos: stack.back().d = std::cos(stack.back().d); break;
                        case BuiltinId::Tan: stack.back().d = std::tan(stack.back().d); break;
                        case BuiltinId::Atan2: {
                            double x = stack.back().d; stack.pop_back();
                            stack.back().d = std::atan2(stack.back().d, x);
                            break;
                        }
                        case BuiltinId::Floor: stack.back().d = std::floor(stack.back().d); break;
                        case BuiltinId::Ceil: stack.back().d = std::ceil(stack.back().d); break;
                        case BuiltinId::Round: stack.back().d = std::round(stack.back().d); break;
                        case BuiltinId::Abs: {
                            if (stack.back().tag == FastVal::Tag::Int) stack.back().i = std::abs(stack.back().i);
                            else stack.back().d = std::abs(stack.back().d);
                            break;
                        }
                        case BuiltinId::Min:
                        case BuiltinId::Max: {
                            FastVal b = stack.back(); stack.pop_back();
                            FastVal& a = stack.back();
                            bool takeMin = (bid == BuiltinId::Min);
                            if (a.tag == FastVal::Tag::Int) a.i = takeMin ? std::min(a.i, b.i) : std::max(a.i, b.i);
                            else a.d = takeMin ? std::min(a.d, b.d) : std::max(a.d, b.d);
                            break;
                        }
                        case BuiltinId::Clamp: {
                            FastVal hi = stack.back(); stack.pop_back();
                            FastVal lo = stack.back(); stack.pop_back();
                            FastVal& v = stack.back();
                            if (v.tag == FastVal::Tag::Int) v.i = std::clamp(v.i, lo.i, hi.i);
                            else v.d = std::clamp(v.d, lo.d, hi.d);
                            break;
                        }
                        case BuiltinId::SeedRand: {
                            int64_t seed = stack.back().i; stack.pop_back();
                            rng_.seed((uint64_t)seed);
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::RandInt: {
                            int64_t hi = stack.back().i; stack.pop_back();
                            int64_t lo = stack.back().i; stack.pop_back();
                            if (hi < lo) std::swap(lo, hi);
                            std::uniform_int_distribution<int64_t> dist(lo, hi);
                            stack.push_back(FastVal::makeInt(dist(rng_)));
                            break;
                        }
                        case BuiltinId::RandF64: {
                            std::uniform_real_distribution<double> dist(0.0, 1.0);
                            stack.push_back(FastVal::makeFloat(dist(rng_)));
                            break;
                        }
                        case BuiltinId::ClockNs: {
                            auto now = std::chrono::steady_clock::now();
                            stack.push_back(FastVal::makeInt(std::chrono::duration_cast<std::chrono::nanoseconds>(now - startTime_).count()));
                            break;
                        }
                        case BuiltinId::ClockMs: {
                            auto now = std::chrono::steady_clock::now();
                            stack.push_back(FastVal::makeInt(std::chrono::duration_cast<std::chrono::milliseconds>(now - startTime_).count()));
                            break;
                        }
                        case BuiltinId::CanvasInit: {
                            canvasH = stack.back().i; stack.pop_back();
                            canvasW = stack.back().i; stack.pop_back();
                            hasCanvas = true;
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::ClearScreen: {
                            int64_t bl = stack.back().i; stack.pop_back();
                            int64_t g = stack.back().i; stack.pop_back();
                            int64_t r = stack.back().i; stack.pop_back();
                            hasCanvas = true;
                            if (drawCmds.size() < 4000) drawCmds.push_back({"clear", 0, 0, 0, 0, r, g, bl, ""});
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::DrawRect:
                        case BuiltinId::DrawLine: {
                            int64_t bl = stack.back().i; stack.pop_back();
                            int64_t g = stack.back().i; stack.pop_back();
                            int64_t r = stack.back().i; stack.pop_back();
                            int64_t d = stack.back().i; stack.pop_back();
                            int64_t c = stack.back().i; stack.pop_back();
                            int64_t b = stack.back().i; stack.pop_back();
                            int64_t a = stack.back().i; stack.pop_back();
                            hasCanvas = true;
                            if (drawCmds.size() < 4000) drawCmds.push_back({bid == BuiltinId::DrawRect ? "rect" : "line", a, b, c, d, r, g, bl, ""});
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::DrawCircle: {
                            int64_t bl = stack.back().i; stack.pop_back();
                            int64_t g = stack.back().i; stack.pop_back();
                            int64_t r = stack.back().i; stack.pop_back();
                            int64_t rad = stack.back().i; stack.pop_back();
                            int64_t cy = stack.back().i; stack.pop_back();
                            int64_t cx = stack.back().i; stack.pop_back();
                            hasCanvas = true;
                            if (drawCmds.size() < 4000) drawCmds.push_back({"circle", cx, cy, rad, 0, r, g, bl, ""});
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::DrawText: {
                            int64_t bl = stack.back().i; stack.pop_back();
                            int64_t g = stack.back().i; stack.pop_back();
                            int64_t r = stack.back().i; stack.pop_back();
                            int64_t sz = stack.back().i; stack.pop_back();
                            int64_t y = stack.back().i; stack.pop_back();
                            int64_t x = stack.back().i; stack.pop_back();
                            std::string txt = strPool_[stack.back().handle]; stack.pop_back();
                            hasCanvas = true;
                            if (drawCmds.size() < 4000) drawCmds.push_back({"text", x, y, sz, 0, r, g, bl, std::move(txt)});
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::Assert: {
                            std::string msg = "Assertion failed";
                            if (argc == 2) {
                                msg = strPool_[stack.back().handle];
                                stack.pop_back();
                            }
                            bool okCond = stack.back().b;
                            stack.pop_back();
                            if (!okCond) {
                                runtimeErr(msg);
                                return out.str();
                            }
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::AssertEq: {
                            FastVal expected = stack.back(); stack.pop_back();
                            FastVal actual = stack.back(); stack.pop_back();
                            if (!valEquals(actual, expected)) {
                                runtimeErr("assert_eq failed: got " + valToStr(actual) + ", expected " + valToStr(expected));
                                return out.str();
                            }
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::Trim: {
                            std::string s = strPool_[stack.back().handle]; stack.pop_back();
                            size_t first = 0;
                            while (first < s.size() && std::isspace((unsigned char)s[first])) ++first;
                            size_t last = s.size();
                            while (last > first && std::isspace((unsigned char)s[last - 1])) --last;
                            stack.push_back(FastVal::makeStr(allocStr(s.substr(first, last - first))));
                            break;
                        }
                        case BuiltinId::Upper: {
                            std::string s = strPool_[stack.back().handle]; stack.pop_back();
                            for (char& ch : s) ch = (char)std::toupper((unsigned char)ch);
                            stack.push_back(FastVal::makeStr(allocStr(std::move(s))));
                            break;
                        }
                        case BuiltinId::Lower: {
                            std::string s = strPool_[stack.back().handle]; stack.pop_back();
                            for (char& ch : s) ch = (char)std::tolower((unsigned char)ch);
                            stack.push_back(FastVal::makeStr(allocStr(std::move(s))));
                            break;
                        }
                        case BuiltinId::StartsWith: {
                            std::string pfx = strPool_[stack.back().handle]; stack.pop_back();
                            std::string s = strPool_[stack.back().handle]; stack.pop_back();
                            stack.push_back(FastVal::makeBool(s.size() >= pfx.size() && s.compare(0, pfx.size(), pfx) == 0));
                            break;
                        }
                        case BuiltinId::EndsWith: {
                            std::string sfx = strPool_[stack.back().handle]; stack.pop_back();
                            std::string s = strPool_[stack.back().handle]; stack.pop_back();
                            stack.push_back(FastVal::makeBool(s.size() >= sfx.size() && s.compare(s.size() - sfx.size(), sfx.size(), sfx) == 0));
                            break;
                        }
                        case BuiltinId::Split: {
                            std::string delim = strPool_[stack.back().handle]; stack.pop_back();
                            std::string s = strPool_[stack.back().handle]; stack.pop_back();
                            std::vector<FastVal> parts;
                            if (delim.empty()) {
                                for (char ch : s) parts.push_back(FastVal::makeStr(allocStr(std::string(1, ch))));
                            } else {
                                size_t pos = 0;
                                while (true) {
                                    size_t found = s.find(delim, pos);
                                    if (found == std::string::npos) {
                                        parts.push_back(FastVal::makeStr(allocStr(s.substr(pos))));
                                        break;
                                    }
                                    parts.push_back(FastVal::makeStr(allocStr(s.substr(pos, found - pos))));
                                    pos = found + delim.size();
                                }
                            }
                            stack.push_back(FastVal::makeArr(allocArr(std::move(parts))));
                            break;
                        }
                        case BuiltinId::Join: {
                            std::string sep = strPool_[stack.back().handle]; stack.pop_back();
                            uint32_t ah = stack.back().handle; stack.pop_back();
                            const auto& vec = arrPool_[ah];
                            std::string res;
                            for (size_t i = 0; i < vec.size(); ++i) {
                                if (i > 0) res += sep;
                                res += strPool_[vec[i].handle];
                            }
                            stack.push_back(FastVal::makeStr(allocStr(std::move(res))));
                            break;
                        }
                        case BuiltinId::Replace: {
                            std::string nw = strPool_[stack.back().handle]; stack.pop_back();
                            std::string old = strPool_[stack.back().handle]; stack.pop_back();
                            std::string s = strPool_[stack.back().handle]; stack.pop_back();
                            if (!old.empty()) {
                                size_t pos = 0;
                                while ((pos = s.find(old, pos)) != std::string::npos) {
                                    s.replace(pos, old.size(), nw);
                                    pos += nw.size();
                                }
                            }
                            stack.push_back(FastVal::makeStr(allocStr(std::move(s))));
                            break;
                        }
                        case BuiltinId::Sort: {
                            uint32_t ah = stack.back().handle; stack.pop_back();
                            auto& vec = arrPool_[ah];
                            if (vec.size() > 1) {
                                auto tag = vec[0].tag;
                                std::sort(vec.begin(), vec.end(), [&](const FastVal& a, const FastVal& b) {
                                    if (tag == FastVal::Tag::Int) return a.i < b.i;
                                    if (tag == FastVal::Tag::Float) return a.d < b.d;
                                    if (tag == FastVal::Tag::Str) return strPool_[a.handle] < strPool_[b.handle];
                                    return false;
                                });
                            }
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        case BuiltinId::Reverse: {
                            uint32_t ah = stack.back().handle; stack.pop_back();
                            auto& vec = arrPool_[ah];
                            std::reverse(vec.begin(), vec.end());
                            stack.push_back(FastVal::makeVoid());
                            break;
                        }
                        default:
                            stack.push_back(FastVal::makeVoid());
                            break;
                    }
                    break;
                }
                case OpCode::RET: {
                    if (frames.empty()) return out.str();
                    Frame f = frames.back();
                    frames.pop_back();
                    ip = f.returnIp;
                    if (ip >= codeSize) return out.str();
                    break;
                }
                case OpCode::HALT:
                    return out.str();
            }
        }
        return out.str();
    }
};

// ============================================================================
// 7. Native C++20 Code Generator (Zero-Overhead -O3 Lowering)
// ============================================================================

class CppCodeGen {
public:
    std::string emitProgram(const Program& prog) {
        std::ostringstream out;
        out << "// Lowered from Velo (.vl) to zero-overhead C++20\n"
            << "#include <algorithm>\n"
            << "#include <cctype>\n"
            << "#include <chrono>\n"
            << "#include <cmath>\n"
            << "#include <cstdint>\n"
            << "#include <iomanip>\n"
            << "#include <iostream>\n"
            << "#include <random>\n"
            << "#include <sstream>\n"
            << "#include <stdexcept>\n"
            << "#include <string>\n"
            << "#include <vector>\n\n"
            << "static const auto _vl_t0 = std::chrono::steady_clock::now();\n"
            << "static std::mt19937_64 _vl_rng(std::random_device{}());\n"
            << "static inline int64_t vl_builtin_clock_ns() {\n"
            << "  return std::chrono::duration_cast<std::chrono::nanoseconds>(std::chrono::steady_clock::now() - _vl_t0).count();\n"
            << "}\n"
            << "static inline int64_t vl_builtin_clock_ms() {\n"
            << "  return std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - _vl_t0).count();\n"
            << "}\n"
            << "static inline int64_t vl_builtin_rand_int(int64_t lo, int64_t hi) {\n"
            << "  if (hi < lo) std::swap(lo, hi);\n"
            << "  return std::uniform_int_distribution<int64_t>(lo, hi)(_vl_rng);\n"
            << "}\n"
            << "static inline double vl_builtin_rand_f64() {\n"
            << "  return std::uniform_real_distribution<double>(0.0, 1.0)(_vl_rng);\n"
            << "}\n"
            << "template<typename T> static inline void vl_print_val(const T& v) { std::cout << v; }\n"
            << "static inline void vl_print_val(bool v) { std::cout << (v ? \"true\" : \"false\"); }\n"
            << "template<typename T> static inline void vl_print_val(const std::vector<T>& vec) {\n"
            << "  std::cout << '[';\n"
            << "  for (size_t i = 0; i < vec.size(); ++i) { if (i) std::cout << \", \"; vl_print_val(vec[i]); }\n"
            << "  std::cout << ']';\n"
            << "}\n"
            << "template<typename T> static inline std::string vl_to_str(const T& v) {\n"
            << "  std::ostringstream oss; oss << std::setprecision(12) << v; return oss.str();\n"
            << "}\n"
            << "static inline std::string vl_to_str(bool v) { return v ? \"true\" : \"false\"; }\n"
            << "static inline std::string vl_to_str(const std::string& v) { return v; }\n"
            << "static inline int64_t vl_to_i64(const std::string& s) { try { return std::stoll(s); } catch (...) { return 0; } }\n"
            << "template<typename T> static inline int64_t vl_to_i64(T v) { return static_cast<int64_t>(v); }\n"
            << "static inline double vl_to_f64(const std::string& s) { try { return std::stod(s); } catch (...) { return 0.0; } }\n"
            << "template<typename T> static inline double vl_to_f64(T v) { return static_cast<double>(v); }\n"
            << "template<typename T, typename U> static inline bool vl_contains(const std::vector<T>& v, const U& x) {\n"
            << "  return std::find(v.begin(), v.end(), static_cast<T>(x)) != v.end();\n"
            << "}\n"
            << "static inline bool vl_contains(const std::string& s, const std::string& sub) {\n"
            << "  return s.find(sub) != std::string::npos;\n"
            << "}\n"
            << "static inline void vl_assert(bool cond, const std::string& msg = \"Assertion failed\") {\n"
            << "  if (!cond) throw std::runtime_error(msg);\n"
            << "}\n"
            << "template<typename T, typename U> static inline void vl_assert_eq(const T& a, const U& b) {\n"
            << "  if (!(a == static_cast<T>(b))) throw std::runtime_error(\"assert_eq failed: got \" + vl_to_str(a) + \", expected \" + vl_to_str(b));\n"
            << "}\n"
            << "static inline std::string vl_trim(const std::string& s) {\n"
            << "  size_t a = 0; while (a < s.size() && std::isspace(static_cast<unsigned char>(s[a]))) ++a;\n"
            << "  size_t b = s.size(); while (b > a && std::isspace(static_cast<unsigned char>(s[b - 1]))) --b;\n"
            << "  return s.substr(a, b - a);\n"
            << "}\n"
            << "static inline std::string vl_upper(std::string s) { for (char& c : s) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c))); return s; }\n"
            << "static inline std::string vl_lower(std::string s) { for (char& c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c))); return s; }\n"
            << "static inline bool vl_starts_with(const std::string& s, const std::string& p) { return s.size() >= p.size() && s.compare(0, p.size(), p) == 0; }\n"
            << "static inline bool vl_ends_with(const std::string& s, const std::string& p) { return s.size() >= p.size() && s.compare(s.size() - p.size(), p.size(), p) == 0; }\n"
            << "static inline std::vector<std::string> vl_split(const std::string& s, const std::string& d) {\n"
            << "  std::vector<std::string> res;\n"
            << "  if (d.empty()) { for (char c : s) res.emplace_back(1, c); return res; }\n"
            << "  size_t pos = 0;\n"
            << "  while (true) { size_t f = s.find(d, pos); if (f == std::string::npos) { res.push_back(s.substr(pos)); break; } res.push_back(s.substr(pos, f - pos)); pos = f + d.size(); }\n"
            << "  return res;\n"
            << "}\n"
            << "static inline std::string vl_join(const std::vector<std::string>& v, const std::string& sep) {\n"
            << "  std::string out; for (size_t i = 0; i < v.size(); ++i) { if (i) out += sep; out += v[i]; } return out;\n"
            << "}\n"
            << "static inline std::string vl_replace(std::string s, const std::string& o, const std::string& n) {\n"
            << "  if (!o.empty()) { size_t p = 0; while ((p = s.find(o, p)) != std::string::npos) { s.replace(p, o.size(), n); p += n.size(); } }\n"
            << "  return s;\n"
            << "}\n"
            << "static inline void vl_canvas_init(int64_t, int64_t) {}\n"
            << "static inline void vl_clear_screen(int64_t, int64_t, int64_t) {}\n"
            << "static inline void vl_draw_rect(int64_t, int64_t, int64_t, int64_t, int64_t, int64_t, int64_t) {}\n"
            << "static inline void vl_draw_circle(int64_t, int64_t, int64_t, int64_t, int64_t, int64_t) {}\n"
            << "static inline void vl_draw_line(int64_t, int64_t, int64_t, int64_t, int64_t, int64_t, int64_t) {}\n"
            << "static inline void vl_draw_text(const std::string&, int64_t, int64_t, int64_t, int64_t, int64_t, int64_t) {}\n\n";

        for (const auto& sd : prog.structs) {
            out << "struct vl_" << sd.name << " {\n";
            for (const auto& f : sd.fields) {
                out << "  " << f.type.toCpp() << " vl_" << f.name << "{};\n";
            }
            out << "};\n"
                << "static inline void vl_print_val(const vl_" << sd.name << "& s) {\n"
                << "  std::cout << \"" << sd.name << " { \";\n";
            for (size_t i = 0; i < sd.fields.size(); ++i) {
                if (i > 0) out << "  std::cout << \", \";\n";
                out << "  vl_print_val(s.vl_" << sd.fields[i].name << ");\n";
            }
            out << "  std::cout << \" }\";\n}\n\n";
        }

        // Globals
        for (const auto& g : prog.globals) {
            Type t = g->hasTypeAnnot ? g->typeAnnot : g->init->inferredType;
            out << "static " << t.toCpp() << " vl_" << g->name << "{};\n";
        }
        if (!prog.globals.empty()) out << "\n";

        // Forward declarations
        for (const auto& fn : prog.functions) {
            if (fn.name == "main") continue;
            emitSignature(out, fn);
            out << ";\n";
        }
        out << "\n";

        for (const auto& fn : prog.functions) {
            if (fn.name == "main") continue;
            emitSignature(out, fn);
            out << " {\n";
            for (const auto& s : fn.body->stmts) emitStmt(out, s, 1);
            out << "}\n\n";
        }

        out << "int main() {\n"
            << "  std::ios::sync_with_stdio(false);\n"
            << "  std::cout << std::setprecision(12);\n";
        for (const auto& g : prog.globals) {
            out << "  vl_" << g->name << " = ";
            emitExpr(out, g->init);
            out << ";\n";
        }
        bool hasMain = false;
        bool hasStart = false;
        bool hasDraw = false;
        for (const auto& fn : prog.functions) {
            if (fn.name == "main") {
                hasMain = true;
                for (const auto& s : fn.body->stmts) emitStmt(out, s, 1);
            } else if (fn.name == "start") hasStart = true;
            else if (fn.name == "draw") hasDraw = true;
        }
        if (!hasMain) {
            if (hasStart) out << "  vl_start();\n";
            if (hasDraw) out << "  vl_draw();\n";
        }
        out << "  return 0;\n}\n";
        return out.str();
    }

private:
    static void indent(std::ostringstream& out, int depth) {
        for (int i = 0; i < depth; ++i) out << "  ";
    }

    static bool isComposite(const Type& t) {
        return t.kind == BaseType::Array || t.kind == BaseType::Struct || t.kind == BaseType::Str;
    }

    void emitSignature(std::ostringstream& out, const FnDecl& fn) {
        out << fn.returnType.toCpp() << " vl_" << fn.name << "(";
        for (size_t i = 0; i < fn.params.size(); ++i) {
            if (i > 0) out << ", ";
            const auto& p = fn.params[i];
            if (p.isMut) out << p.type.toCpp() << "& ";
            else if (isComposite(p.type)) out << "const " << p.type.toCpp() << "& ";
            else out << p.type.toCpp() << " ";
            out << "vl_" << p.name;
        }
        out << ")";
    }

    void emitStmt(std::ostringstream& out, const StmtPtr& s, int d) {
        if (auto blk = std::dynamic_pointer_cast<BlockStmt>(s)) {
            indent(out, d); out << "{\n";
            for (const auto& sub : blk->stmts) emitStmt(out, sub, d + 1);
            indent(out, d); out << "}\n";
        } else if (auto vd = std::dynamic_pointer_cast<VarDeclStmt>(s)) {
            indent(out, d);
            Type t = vd->hasTypeAnnot ? vd->typeAnnot : vd->init->inferredType;
            if (!vd->isMut && (t.kind == BaseType::I64 || t.kind == BaseType::F64 || t.kind == BaseType::Bool)) {
                out << "const " << t.toCpp() << " vl_" << vd->name << " = ";
            } else {
                out << t.toCpp() << " vl_" << vd->name << " = ";
            }
            emitExpr(out, vd->init);
            out << ";\n";
        } else if (auto as = std::dynamic_pointer_cast<AssignStmt>(s)) {
            indent(out, d);
            emitExpr(out, as->target);
            out << " " << as->op << " ";
            emitExpr(out, as->value);
            out << ";\n";
        } else if (auto es = std::dynamic_pointer_cast<ExprStmt>(s)) {
            indent(out, d);
            emitExpr(out, es->expr);
            out << ";\n";
        } else if (auto ifs = std::dynamic_pointer_cast<IfStmt>(s)) {
            indent(out, d); out << "if (";
            emitExpr(out, ifs->cond);
            out << ") {\n";
            for (const auto& sub : ifs->thenBranch->stmts) emitStmt(out, sub, d + 1);
            indent(out, d); out << "}";
            if (ifs->elseBranch) {
                out << " else ";
                if (auto subIf = std::dynamic_pointer_cast<IfStmt>(ifs->elseBranch)) {
                    out << "{\n";
                    emitStmt(out, subIf, d + 1);
                    indent(out, d); out << "}\n";
                } else if (auto subBlk = std::dynamic_pointer_cast<BlockStmt>(ifs->elseBranch)) {
                    out << "{\n";
                    for (const auto& sub : subBlk->stmts) emitStmt(out, sub, d + 1);
                    indent(out, d); out << "}\n";
                }
            } else {
                out << "\n";
            }
        } else if (auto ws = std::dynamic_pointer_cast<WhileStmt>(s)) {
            indent(out, d); out << "while (";
            emitExpr(out, ws->cond);
            out << ") {\n";
            for (const auto& sub : ws->body->stmts) emitStmt(out, sub, d + 1);
            indent(out, d); out << "}\n";
        } else if (auto fr = std::dynamic_pointer_cast<ForRangeStmt>(s)) {
            indent(out, d);
            out << "for (int64_t vl_" << fr->varName << " = ";
            emitExpr(out, fr->start);
            out << ", _end_" << fr->varName << " = ";
            emitExpr(out, fr->end);
            out << "; vl_" << fr->varName << (fr->inclusive ? " <= " : " < ")
                << "_end_" << fr->varName << "; ++vl_" << fr->varName << ") {\n";
            for (const auto& sub : fr->body->stmts) emitStmt(out, sub, d + 1);
            indent(out, d); out << "}\n";
        } else if (auto fi = std::dynamic_pointer_cast<ForInStmt>(s)) {
            indent(out, d);
            out << "for (const auto& vl_" << fi->varName << " : ";
            emitExpr(out, fi->iterable);
            out << ") {\n";
            for (const auto& sub : fi->body->stmts) emitStmt(out, sub, d + 1);
            indent(out, d); out << "}\n";
        } else if (auto ms = std::dynamic_pointer_cast<MatchStmt>(s)) {
            static int matchCounter = 0;
            int id = matchCounter++;
            indent(out, d);
            out << "{\n";
            indent(out, d + 1);
            out << "const auto _vl_m" << id << " = ";
            emitExpr(out, ms->target);
            out << ";\n";
            bool firstArm = true;
            for (const auto& arm : ms->arms) {
                indent(out, d + 1);
                if (arm.isDefault) {
                    out << (firstArm ? "if (true) {\n" : "else {\n");
                } else {
                    out << (firstArm ? "if (" : "else if (");
                    for (size_t i = 0; i < arm.patterns.size(); ++i) {
                        if (i > 0) out << " || ";
                        out << "_vl_m" << id << " == ";
                        emitExpr(out, arm.patterns[i]);
                    }
                    out << ") {\n";
                }
                for (const auto& sub : arm.body->stmts) emitStmt(out, sub, d + 2);
                indent(out, d + 1); out << "}\n";
                firstArm = false;
            }
            indent(out, d); out << "}\n";
        } else if (auto rs = std::dynamic_pointer_cast<ReturnStmt>(s)) {
            indent(out, d); out << "return";
            if (rs->value) { out << " "; emitExpr(out, rs->value); }
            out << ";\n";
        } else if (std::dynamic_pointer_cast<BreakStmt>(s)) {
            indent(out, d); out << "break;\n";
        } else if (std::dynamic_pointer_cast<ContinueStmt>(s)) {
            indent(out, d); out << "continue;\n";
        }
    }

    void emitExpr(std::ostringstream& out, const ExprPtr& e) {
        if (auto iv = std::dynamic_pointer_cast<IntExpr>(e)) {
            if (iv->value == std::numeric_limits<int64_t>::min()) out << "std::numeric_limits<int64_t>::min()";
            else out << "static_cast<int64_t>(" << iv->value << "LL)";
        } else if (auto fv = std::dynamic_pointer_cast<FloatExpr>(e)) {
            out << std::setprecision(15) << fv->value;
            if (std::floor(fv->value) == fv->value && std::isfinite(fv->value)) out << ".0";
        } else if (auto bv = std::dynamic_pointer_cast<BoolExpr>(e)) {
            out << (bv->value ? "true" : "false");
        } else if (auto sv = std::dynamic_pointer_cast<StrExpr>(e)) {
            out << cppStringLiteral(sv->value);
        } else if (auto v = std::dynamic_pointer_cast<VarExpr>(e)) {
            out << "vl_" << v->name;
        } else if (auto u = std::dynamic_pointer_cast<UnaryExpr>(e)) {
            out << "(" << u->op; emitExpr(out, u->operand); out << ")";
        } else if (auto b = std::dynamic_pointer_cast<BinaryExpr>(e)) {
            out << "("; emitExpr(out, b->left); out << " " << b->op << " "; emitExpr(out, b->right); out << ")";
        } else if (auto al = std::dynamic_pointer_cast<ArrayLitExpr>(e)) {
            out << al->inferredType.toCpp() << "{";
            for (size_t i = 0; i < al->elements.size(); ++i) {
                if (i > 0) out << ", ";
                emitExpr(out, al->elements[i]);
            }
            out << "}";
        } else if (auto idx = std::dynamic_pointer_cast<IndexExpr>(e)) {
            emitExpr(out, idx->target);
            out << ".at(static_cast<size_t>("; emitExpr(out, idx->index); out << "))";
        } else if (auto fld = std::dynamic_pointer_cast<FieldExpr>(e)) {
            emitExpr(out, fld->target);
            out << ".vl_" << fld->field;
        } else if (auto sl = std::dynamic_pointer_cast<StructLitExpr>(e)) {
            out << "vl_" << sl->structName << "{";
            for (size_t i = 0; i < sl->fields.size(); ++i) {
                if (i > 0) out << ", ";
                out << ".vl_" << sl->fields[i].name << " = ";
                emitExpr(out, sl->fields[i].value);
            }
            out << "}";
        } else if (auto call = std::dynamic_pointer_cast<CallExpr>(e)) {
            const std::string& fn = call->callee;
            if (fn == "print" || fn == "println") {
                out << "([&](){ ";
                for (size_t i = 0; i < call->args.size(); ++i) {
                    if (i > 0) out << "std::cout << ' '; ";
                    out << "vl_print_val("; emitExpr(out, call->args[i]); out << "); ";
                }
                if (fn == "println") out << "std::cout << '\\n'; ";
                out << "}())";
            } else if (fn == "len") {
                out << "static_cast<int64_t>("; emitExpr(out, call->args[0]); out << ".size())";
            } else if (fn == "push") {
                emitExpr(out, call->args[0]); out << ".push_back("; emitExpr(out, call->args[1]); out << ")";
            } else if (fn == "pop") {
                out << "([&](){ auto& _a = "; emitExpr(out, call->args[0]);
                out << "; if (_a.empty()) throw std::runtime_error(\"pop on empty array\"); auto _v = std::move(_a.back()); _a.pop_back(); return _v; }())";
            } else if (fn == "insert") {
                out << "([&](){ auto& _a = "; emitExpr(out, call->args[0]);
                out << "; _a.insert(_a.begin() + ("; emitExpr(out, call->args[1]);
                out << "), "; emitExpr(out, call->args[2]); out << "); }())";
            } else if (fn == "remove_at") {
                out << "([&](){ auto& _a = "; emitExpr(out, call->args[0]);
                out << "; auto _i = "; emitExpr(out, call->args[1]);
                out << "; auto _v = std::move(_a.at(static_cast<size_t>(_i))); _a.erase(_a.begin() + _i); return _v; }())";
            } else if (fn == "clear") {
                emitExpr(out, call->args[0]); out << ".clear()";
            } else if (fn == "contains") {
                out << "vl_contains("; emitExpr(out, call->args[0]); out << ", "; emitExpr(out, call->args[1]); out << ")";
            } else if (fn == "str_at") {
                out << "std::string(1, ("; emitExpr(out, call->args[0]); out << ").at(static_cast<size_t>("; emitExpr(out, call->args[1]); out << ")))";
            } else if (fn == "substr") {
                out << "("; emitExpr(out, call->args[0]); out << ").substr(static_cast<size_t>("; emitExpr(out, call->args[1]); out << "), static_cast<size_t>("; emitExpr(out, call->args[2]); out << "))";
            } else if (fn == "to_str") {
                out << "vl_to_str("; emitExpr(out, call->args[0]); out << ")";
            } else if (fn == "to_f64") {
                out << "vl_to_f64("; emitExpr(out, call->args[0]); out << ")";
            } else if (fn == "to_i64") {
                out << "vl_to_i64("; emitExpr(out, call->args[0]); out << ")";
            } else if (fn == "sqrt" || fn == "pow" || fn == "sin" || fn == "cos" || fn == "tan" ||
                       fn == "atan2" || fn == "floor" || fn == "ceil" || fn == "round") {
                out << "std::" << fn << "(";
                for (size_t i = 0; i < call->args.size(); ++i) {
                    if (i > 0) out << ", ";
                    emitExpr(out, call->args[i]);
                }
                out << ")";
            } else if (fn == "abs" || fn == "min" || fn == "max" || fn == "clamp") {
                out << "std::" << fn << "(";
                for (size_t i = 0; i < call->args.size(); ++i) {
                    if (i > 0) out << ", ";
                    emitExpr(out, call->args[i]);
                }
                out << ")";
            } else if (fn == "seed_rand") {
                out << "_vl_rng.seed(static_cast<uint64_t>("; emitExpr(out, call->args[0]); out << "))";
            } else if (fn == "rand_int") {
                out << "vl_builtin_rand_int("; emitExpr(out, call->args[0]); out << ", "; emitExpr(out, call->args[1]); out << ")";
            } else if (fn == "rand_f64") {
                out << "vl_builtin_rand_f64()";
            } else if (fn == "clock_ns") {
                out << "vl_builtin_clock_ns()";
            } else if (fn == "clock_ms") {
                out << "vl_builtin_clock_ms()";
            } else if (fn == "canvas_init" || fn == "clear_screen" || fn == "draw_rect" ||
                       fn == "draw_circle" || fn == "draw_line" || fn == "draw_text" ||
                       fn == "assert" || fn == "assert_eq" || fn == "trim" || fn == "upper" ||
                       fn == "lower" || fn == "starts_with" || fn == "ends_with" ||
                       fn == "split" || fn == "join" || fn == "replace") {
                out << "vl_" << fn << "(";
                for (size_t i = 0; i < call->args.size(); ++i) {
                    if (i > 0) out << ", ";
                    emitExpr(out, call->args[i]);
                }
                out << ")";
            } else if (fn == "sort") {
                out << "([&](){ auto& _a = "; emitExpr(out, call->args[0]);
                out << "; std::sort(_a.begin(), _a.end()); }())";
            } else if (fn == "reverse") {
                out << "([&](){ auto& _a = "; emitExpr(out, call->args[0]);
                out << "; std::reverse(_a.begin(), _a.end()); }())";
            } else {
                out << "vl_" << fn << "(";
                for (size_t i = 0; i < call->args.size(); ++i) {
                    if (i > 0) out << ", ";
                    emitExpr(out, call->args[i]);
                }
                out << ")";
            }
        }
    }
};

static void printDrawCmdsJson(std::ostream& os, const std::vector<DrawCmd>& cmds) {
    os << "[";
    for (size_t i = 0; i < cmds.size(); ++i) {
        if (i) os << ",";
        const auto& c = cmds[i];
        os << "{\"kind\":\"" << c.kind << "\","
           << "\"a\":" << c.a << ",\"b\":" << c.b << ",\"c\":" << c.c << ",\"d\":" << c.d << ","
           << "\"r\":" << c.r << ",\"g\":" << c.g << ",\"bl\":" << c.bl << ","
           << "\"text\":\"" << jsonEscape(c.text) << "\"}";
    }
    os << "]";
}

} // namespace velo

int main(int argc, char** argv) {
    using namespace velo;
    bool runVm = true;
    bool runTestsMode = false;
    bool emitCppOnly = false;
    bool gameLoop = false;
    std::string inputPath;

    for (int i = 1; i < argc; ++i) {
        std::string a = argv[i];
        if (a == "--no-run") runVm = false;
        else if (a == "--test") { runTestsMode = true; runVm = false; }
        else if (a == "--emit-cpp") { emitCppOnly = true; runVm = false; }
        else if (a == "--game-loop") { gameLoop = true; }
        else inputPath = a;
    }

    if (gameLoop) {
        // Read Velo source up to sentinel line <<<VELO_EOF>>>
        std::ostringstream ss;
        std::string line;
        while (std::getline(std::cin, line)) {
            if (line == "<<<VELO_EOF>>>") break;
            ss << line << "\n";
        }
        std::string source = ss.str();
        std::vector<Diagnostic> diags;
        Lexer lexer(source);
        auto tokens = lexer.tokenize(diags);
        Parser parser(tokens);
        Program prog = parser.parse(diags);
        TypeChecker checker;
        if (diags.empty()) checker.check(prog, diags);
        if (!diags.empty()) {
            std::cout << "{\"ok\":false,\"diagnostics\":[";
            for (size_t i = 0; i < diags.size(); ++i) {
                if (i) std::cout << ",";
                std::cout << "{\"severity\":\"" << jsonEscape(diags[i].severity) << "\","
                          << "\"line\":" << diags[i].line << ",\"column\":" << diags[i].column << ","
                          << "\"message\":\"" << jsonEscape(diags[i].message) << "\","
                          << "\"hint\":\"" << jsonEscape(diags[i].hint) << "\"}";
            }
            std::cout << "]}\n" << std::flush;
            return 0;
        }
        BytecodeCompiler bcc;
        BytecodeModule bc = bcc.compile(prog);
        VeloVM vm;
        auto t0 = std::chrono::steady_clock::now();
        std::string outStr = vm.initGame(bc, diags);
        auto t1 = std::chrono::steady_clock::now();
        auto execUs = std::chrono::duration_cast<std::chrono::microseconds>(t1 - t0).count();
        std::cout << "{\"ok\":" << (diags.empty() ? "true" : "false")
                  << ",\"width\":" << vm.canvasW << ",\"height\":" << vm.canvasH
                  << ",\"commands\":";
        printDrawCmdsJson(std::cout, vm.drawCmds);
        std::cout << ",\"stdout\":\"" << jsonEscape(outStr) << "\""
                  << ",\"execUs\":" << execUs << ",\"vmSteps\":" << vm.stepsExecuted;
        if (!diags.empty()) std::cout << ",\"error\":\"" << jsonEscape(diags[0].message) << "\"";
        std::cout << "}\n" << std::flush;

        std::string cmd;
        while (std::getline(std::cin, cmd)) {
            if (cmd == "QUIT") break;
            if (cmd == "RESET") {
                diags.clear();
                vm.stepsExecuted = 0;
                auto s0 = std::chrono::steady_clock::now();
                std::string rOut = vm.initGame(bc, diags);
                auto s1 = std::chrono::steady_clock::now();
                auto us = std::chrono::duration_cast<std::chrono::microseconds>(s1 - s0).count();
                std::cout << "{\"ok\":" << (diags.empty() ? "true" : "false")
                          << ",\"width\":" << vm.canvasW << ",\"height\":" << vm.canvasH
                          << ",\"commands\":";
                printDrawCmdsJson(std::cout, vm.drawCmds);
                std::cout << ",\"stdout\":\"" << jsonEscape(rOut) << "\""
                          << ",\"execUs\":" << us << ",\"vmSteps\":" << vm.stepsExecuted;
                if (!diags.empty()) std::cout << ",\"error\":\"" << jsonEscape(diags[0].message) << "\"";
                std::cout << "}\n" << std::flush;
                continue;
            }
            if (cmd.rfind("TICK ", 0) == 0) {
                std::string key = cmd.substr(5);
                diags.clear();
                auto s0 = std::chrono::steady_clock::now();
                std::string tOut = vm.tickGame(bc, key, diags);
                auto s1 = std::chrono::steady_clock::now();
                auto us = std::chrono::duration_cast<std::chrono::microseconds>(s1 - s0).count();
                std::cout << "{\"ok\":" << (diags.empty() ? "true" : "false")
                          << ",\"width\":" << vm.canvasW << ",\"height\":" << vm.canvasH
                          << ",\"commands\":";
                printDrawCmdsJson(std::cout, vm.drawCmds);
                std::cout << ",\"stdout\":\"" << jsonEscape(tOut) << "\""
                          << ",\"execUs\":" << us << ",\"vmSteps\":" << vm.stepsExecuted;
                if (!diags.empty()) {
                    std::cout << ",\"error\":\"" << jsonEscape(diags[0].message) << "\"";
                }
                std::cout << "}\n" << std::flush;
            }
        }
        return 0;
    }

    std::string source;
    if (!inputPath.empty()) {
        std::ifstream ifs(inputPath);
        if (!ifs) {
            std::cerr << "Failed to open source file: " << inputPath << "\n";
            return 1;
        }
        std::ostringstream ss;
        ss << ifs.rdbuf();
        source = ss.str();
    } else {
        std::ostringstream ss;
        ss << std::cin.rdbuf();
        source = ss.str();
    }

    std::vector<Diagnostic> diags;
    auto t0 = std::chrono::steady_clock::now();
    Lexer lexer(source);
    auto tokens = lexer.tokenize(diags);
    auto t1 = std::chrono::steady_clock::now();

    Parser parser(tokens);
    Program prog = parser.parse(diags);
    auto t2 = std::chrono::steady_clock::now();

    TypeChecker checker;
    if (diags.empty()) {
        checker.check(prog, diags);
    }
    auto t3 = std::chrono::steady_clock::now();

    bool ok = diags.empty();
    BytecodeModule bc;
    std::string cppCode;
    auto t4 = t3;
    if (ok) {
        BytecodeCompiler bcc;
        bc = bcc.compile(prog);
        CppCodeGen cgen;
        cppCode = cgen.emitProgram(prog);
        t4 = std::chrono::steady_clock::now();
    }

    if (emitCppOnly) {
        if (!ok) {
            for (const auto& d : diags) {
                std::cerr << d.line << ":" << d.column << " error: " << d.message << "\n";
            }
            return 1;
        }
        std::cout << cppCode;
        return 0;
    }

    std::string vmStdout;
    uint64_t vmSteps = 0;
    VeloVM vm;
    std::vector<VeloVM::TestResult> testResults;
    auto t5 = t4;
    auto t6 = t4;
    if (ok && runTestsMode) {
        t5 = std::chrono::steady_clock::now();
        testResults = vm.runTests(bc);
        t6 = std::chrono::steady_clock::now();
    } else if (ok && runVm) {
        t5 = std::chrono::steady_clock::now();
        vmStdout = vm.run(bc, diags);
        vmSteps = vm.stepsExecuted;
        t6 = std::chrono::steady_clock::now();
        if (!diags.empty()) ok = false;
    }

    auto us = [](auto a, auto b) {
        return std::chrono::duration_cast<std::chrono::microseconds>(b - a).count();
    };

    std::cout << "{\n";
    std::cout << "  \"ok\": " << (ok ? "true" : "false") << ",\n";
    std::cout << "  \"isGame\": " << (prog.isGame ? "true" : "false") << ",\n";
    std::cout << "  \"hasCanvas\": " << (vm.hasCanvas ? "true" : "false") << ",\n";
    std::cout << "  \"canvasWidth\": " << vm.canvasW << ",\n";
    std::cout << "  \"canvasHeight\": " << vm.canvasH << ",\n";
    std::cout << "  \"drawCmds\": ";
    printDrawCmdsJson(std::cout, vm.drawCmds);
    std::cout << ",\n";

    std::cout << "  \"diagnostics\": [";
    for (size_t i = 0; i < diags.size(); ++i) {
        if (i) std::cout << ",";
        std::cout << "{\"severity\":\"" << jsonEscape(diags[i].severity) << "\","
                  << "\"line\":" << diags[i].line << ","
                  << "\"column\":" << diags[i].column << ","
                  << "\"message\":\"" << jsonEscape(diags[i].message) << "\","
                  << "\"hint\":\"" << jsonEscape(diags[i].hint) << "\"}";
    }
    std::cout << "],\n";

    std::cout << "  \"tokens\": [";
    size_t tokCount = 0;
    for (const auto& t : tokens) {
        if (t.kind == TokenKind::Newline || t.kind == TokenKind::Eof) continue;
        if (tokCount >= 300) break;
        if (tokCount > 0) std::cout << ",";
        std::cout << "{\"kind\":\"" << tokenKindName(t.kind) << "\","
                  << "\"lexeme\":\"" << jsonEscape(t.lexeme) << "\","
                  << "\"line\":" << t.line << ",\"col\":" << t.col << "}";
        tokCount++;
    }
    std::cout << "],\n";

    std::cout << "  \"ast\": {\"structs\":[";
    for (size_t i = 0; i < prog.structs.size(); ++i) {
        if (i) std::cout << ",";
        std::cout << "{\"name\":\"" << jsonEscape(prog.structs[i].name) << "\",\"fields\":[";
        for (size_t j = 0; j < prog.structs[i].fields.size(); ++j) {
            if (j) std::cout << ",";
            std::cout << "{\"name\":\"" << jsonEscape(prog.structs[i].fields[j].name) << "\","
                      << "\"type\":\"" << jsonEscape(prog.structs[i].fields[j].type.toString()) << "\"}";
        }
        std::cout << "]}";
    }
    std::cout << "],\"functions\":[";
    for (size_t i = 0; i < prog.functions.size(); ++i) {
        if (i) std::cout << ",";
        const auto& fn = prog.functions[i];
        std::cout << "{\"name\":\"" << jsonEscape(fn.name) << "\","
                  << "\"returnType\":\"" << jsonEscape(fn.returnType.toString()) << "\","
                  << "\"line\":" << fn.line << ",\"params\":[";
        for (size_t j = 0; j < fn.params.size(); ++j) {
            if (j) std::cout << ",";
            std::cout << "{\"name\":\"" << jsonEscape(fn.params[j].name) << "\","
                      << "\"mut\":" << (fn.params[j].isMut ? "true" : "false") << ","
                      << "\"type\":\"" << jsonEscape(fn.params[j].type.toString()) << "\"}";
        }
        std::cout << "]}";
    }
    std::cout << "],\"globals\":[";
    for (size_t i = 0; i < prog.globals.size(); ++i) {
        if (i) std::cout << ",";
        const auto& g = prog.globals[i];
        Type gt = g->hasTypeAnnot ? g->typeAnnot : g->init->inferredType;
        std::cout << "{\"name\":\"" << jsonEscape(g->name) << "\","
                  << "\"mut\":" << (g->isMut ? "true" : "false") << ","
                  << "\"type\":\"" << jsonEscape(gt.toString()) << "\","
                  << "\"line\":" << g->line << "}";
    }
    std::cout << "],\"tests\":[";
    for (size_t i = 0; i < prog.tests.size(); ++i) {
        if (i) std::cout << ",";
        std::cout << "{\"name\":\"" << jsonEscape(prog.tests[i].name) << "\","
                  << "\"line\":" << prog.tests[i].line << "}";
    }
    std::cout << "]},\n";

    std::cout << "  \"testResults\": [";
    for (size_t i = 0; i < testResults.size(); ++i) {
        if (i) std::cout << ",";
        const auto& tr = testResults[i];
        std::cout << "{\"name\":\"" << jsonEscape(tr.name) << "\","
                  << "\"passed\":" << (tr.passed ? "true" : "false") << ","
                  << "\"durationUs\":" << tr.durationUs << ","
                  << "\"error\":\"" << jsonEscape(tr.error) << "\","
                  << "\"output\":\"" << jsonEscape(tr.output) << "\"}";
    }
    std::cout << "],\n";

    std::cout << "  \"bytecode\": [";
    size_t bcCap = std::min<size_t>(bc.code.size(), 400);
    for (size_t i = 0; i < bcCap; ++i) {
        if (i) std::cout << ",";
        const auto& ins = bc.code[i];
        std::cout << "{\"addr\":" << i << ",\"op\":\"" << opName(ins.op) << "\","
                  << "\"arg1\":" << ins.arg1 << ",\"arg2\":" << ins.arg2 << ","
                  << "\"strArg\":\"" << jsonEscape(ins.strArg) << "\","
                  << "\"comment\":\"" << jsonEscape(ins.comment) << "\"}";
    }
    std::cout << "],\n";

    std::cout << "  \"cppCode\": \"" << jsonEscape(cppCode) << "\",\n";
    std::cout << "  \"stdout\": \"" << jsonEscape(vmStdout) << "\",\n";
    std::cout << "  \"stats\": {"
              << "\"lexUs\":" << us(t0, t1) << ","
              << "\"parseUs\":" << us(t1, t2) << ","
              << "\"checkUs\":" << us(t2, t3) << ","
              << "\"codegenUs\":" << us(t3, t4) << ","
              << "\"execUs\":" << us(t5, t6) << ","
              << "\"constantsFolded\":" << checker.constantsFolded << ","
              << "\"bytecodeCount\":" << bc.code.size() << ","
              << "\"vmSteps\":" << vmSteps << ","
              << "\"tokenCount\":" << tokens.size()
              << "}\n";
    std::cout << "}\n";
    return 0;
}
