(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.ChessEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const FILES = "abcdefgh";
  const MATE = 100000;
  const VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  const colorOf = piece => piece ? piece[0] : null;
  const typeOf = piece => piece ? piece[1] : null;
  const other = color => color === "w" ? "b" : "w";
  const rowOf = index => Math.floor(index / 8);
  const colOf = index => index % 8;
  const inside = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;
  const indexOf = (row, col) => row * 8 + col;
  const squareName = index => FILES[colOf(index)] + (8 - rowOf(index));
  const squareIndex = name => {
    if (!/^[a-h][1-8]$/.test(name)) throw new Error("Invalid square: " + name);
    return indexOf(8 - Number(name[1]), FILES.indexOf(name[0]));
  };

  function createInitialState() {
    const board = Array(64).fill(null);
    const back = ["r", "n", "b", "q", "k", "b", "n", "r"];
    for (let col = 0; col < 8; col++) {
      board[indexOf(0, col)] = "b" + back[col];
      board[indexOf(1, col)] = "bp";
      board[indexOf(6, col)] = "wp";
      board[indexOf(7, col)] = "w" + back[col];
    }
    return {
      board,
      turn: "w",
      castling: { wk: true, wq: true, bk: true, bq: true },
      enPassant: null,
      halfmove: 0,
      fullmove: 1
    };
  }

  function cloneState(state) {
    return {
      board: state.board.slice(),
      turn: state.turn,
      castling: { ...state.castling },
      enPassant: state.enPassant,
      halfmove: state.halfmove,
      fullmove: state.fullmove
    };
  }

  function isSquareAttacked(state, square, byColor) {
    const row = rowOf(square);
    const col = colOf(square);
    const pawnRow = row + (byColor === "w" ? 1 : -1);
    for (const dc of [-1, 1]) {
      const c = col + dc;
      if (inside(pawnRow, c) && state.board[indexOf(pawnRow, c)] === byColor + "p") return true;
    }
    for (const [dr, dc] of KNIGHT_STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (inside(r, c) && state.board[indexOf(r, c)] === byColor + "n") return true;
    }
    for (const [dr, dc] of KING_STEPS) {
      const r = row + dr;
      const c = col + dc;
      if (inside(r, c) && state.board[indexOf(r, c)] === byColor + "k") return true;
    }
    for (const [dr, dc] of ROOK_DIRS) {
      let r = row + dr;
      let c = col + dc;
      while (inside(r, c)) {
        const piece = state.board[indexOf(r, c)];
        if (piece) {
          if (colorOf(piece) === byColor && ["r", "q"].includes(typeOf(piece))) return true;
          break;
        }
        r += dr;
        c += dc;
      }
    }
    for (const [dr, dc] of BISHOP_DIRS) {
      let r = row + dr;
      let c = col + dc;
      while (inside(r, c)) {
        const piece = state.board[indexOf(r, c)];
        if (piece) {
          if (colorOf(piece) === byColor && ["b", "q"].includes(typeOf(piece))) return true;
          break;
        }
        r += dr;
        c += dc;
      }
    }
    return false;
  }

  function isInCheck(state, color) {
    const king = state.board.indexOf(color + "k");
    return king < 0 || isSquareAttacked(state, king, other(color));
  }

  function generatePseudoMoves(state, color) {
    const moves = [];
    const add = (from, to, extra = {}) => {
      moves.push({ from, to, piece: state.board[from], captured: state.board[to], ...extra });
    };
    const addPawn = (from, to, extra = {}) => {
      const promotionRow = color === "w" ? 0 : 7;
      if (rowOf(to) === promotionRow) {
        for (const promotion of ["q", "r", "b", "n"]) add(from, to, { ...extra, promotion });
      } else {
        add(from, to, extra);
      }
    };

    for (let from = 0; from < 64; from++) {
      const piece = state.board[from];
      if (!piece || colorOf(piece) !== color) continue;
      const type = typeOf(piece);
      const row = rowOf(from);
      const col = colOf(from);

      if (type === "p") {
        const dr = color === "w" ? -1 : 1;
        const startRow = color === "w" ? 6 : 1;
        const oneRow = row + dr;
        if (inside(oneRow, col)) {
          const one = indexOf(oneRow, col);
          if (!state.board[one]) {
            addPawn(from, one);
            const twoRow = row + 2 * dr;
            const two = indexOf(twoRow, col);
            if (row === startRow && !state.board[two]) addPawn(from, two, { doublePawn: true });
          }
        }
        for (const dc of [-1, 1]) {
          const r = row + dr;
          const c = col + dc;
          if (!inside(r, c)) continue;
          const to = indexOf(r, c);
          const target = state.board[to];
          if (target && colorOf(target) !== color && typeOf(target) !== "k") addPawn(from, to);
          if (to === state.enPassant && !target) {
            const capturedFrom = indexOf(row, c);
            if (state.board[capturedFrom] === other(color) + "p") {
              addPawn(from, to, { enPassant: true, capturedFrom, captured: state.board[capturedFrom] });
            }
          }
        }
      }

      if (type === "n" || type === "k") {
        const steps = type === "n" ? KNIGHT_STEPS : KING_STEPS;
        for (const [dr, dc] of steps) {
          const r = row + dr;
          const c = col + dc;
          if (!inside(r, c)) continue;
          const to = indexOf(r, c);
          const target = state.board[to];
          if (!target || (colorOf(target) !== color && typeOf(target) !== "k")) add(from, to);
        }
      }

      if (type === "b" || type === "r" || type === "q") {
        const dirs = type === "b" ? BISHOP_DIRS : type === "r" ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
        for (const [dr, dc] of dirs) {
          let r = row + dr;
          let c = col + dc;
          while (inside(r, c)) {
            const to = indexOf(r, c);
            const target = state.board[to];
            if (!target) {
              add(from, to);
            } else {
              if (colorOf(target) !== color && typeOf(target) !== "k") add(from, to);
              break;
            }
            r += dr;
            c += dc;
          }
        }
      }

      if (type === "k") {
        const enemy = other(color);
        const home = color === "w" ? 60 : 4;
        if (from === home && !isSquareAttacked(state, home, enemy)) {
          const kingSide = color === "w" ? "wk" : "bk";
          const queenSide = color === "w" ? "wq" : "bq";
          const rookKing = color === "w" ? 63 : 7;
          const rookQueen = color === "w" ? 56 : 0;
          if (state.castling[kingSide] && state.board[rookKing] === color + "r" &&
              !state.board[home + 1] && !state.board[home + 2] &&
              !isSquareAttacked(state, home + 1, enemy) && !isSquareAttacked(state, home + 2, enemy)) {
            add(from, home + 2, { castle: "K", rookFrom: rookKing, rookTo: home + 1 });
          }
          if (state.castling[queenSide] && state.board[rookQueen] === color + "r" &&
              !state.board[home - 1] && !state.board[home - 2] && !state.board[home - 3] &&
              !isSquareAttacked(state, home - 1, enemy) && !isSquareAttacked(state, home - 2, enemy)) {
            add(from, home - 2, { castle: "Q", rookFrom: rookQueen, rookTo: home - 1 });
          }
        }
      }
    }
    return moves;
  }

  function applyMove(state, move) {
    const next = cloneState(state);
    const piece = move.piece || state.board[move.from];
    if (!piece) throw new Error("No piece on the source square");
    const color = colorOf(piece);
    const type = typeOf(piece);
    const capturedFrom = move.capturedFrom == null ? move.to : move.capturedFrom;
    const captured = move.captured || state.board[capturedFrom];

    next.board[move.from] = null;
    next.board[capturedFrom] = null;
    next.board[move.to] = move.promotion ? color + move.promotion : piece;

    if (move.rookFrom != null) {
      next.board[move.rookTo] = next.board[move.rookFrom];
      next.board[move.rookFrom] = null;
    }

    if (piece === "wk") {
      next.castling.wk = false;
      next.castling.wq = false;
    }
    if (piece === "bk") {
      next.castling.bk = false;
      next.castling.bq = false;
    }
    if (move.from === 63 || move.to === 63) next.castling.wk = false;
    if (move.from === 56 || move.to === 56) next.castling.wq = false;
    if (move.from === 7 || move.to === 7) next.castling.bk = false;
    if (move.from === 0 || move.to === 0) next.castling.bq = false;

    next.enPassant = move.doublePawn ? (move.from + move.to) / 2 : null;
    next.halfmove = type === "p" || captured ? 0 : state.halfmove + 1;
    if (color === "b") next.fullmove = state.fullmove + 1;
    next.turn = other(color);
    return next;
  }

  function generateMoves(state, color = state.turn) {
    return generatePseudoMoves(state, color).filter(move => !isInCheck(applyMove(state, move), color));
  }

  function toSan(state, move, legalMoves = generateMoves(state)) {
    let san;
    if (move.castle === "K") {
      san = "O-O";
    } else if (move.castle === "Q") {
      san = "O-O-O";
    } else {
      const type = typeOf(move.piece || state.board[move.from]);
      const capture = !!(move.captured || state.board[move.to]);
      if (type === "p") {
        san = capture ? squareName(move.from)[0] + "x" + squareName(move.to) : squareName(move.to);
        if (move.promotion) san += "=" + move.promotion.toUpperCase();
      } else {
        const alternatives = legalMoves.filter(candidate =>
          candidate.from !== move.from && candidate.to === move.to &&
          typeOf(candidate.piece) === type && colorOf(candidate.piece) === colorOf(move.piece));
        let disambiguation = "";
        if (alternatives.length) {
          const sameFile = alternatives.some(candidate => colOf(candidate.from) === colOf(move.from));
          const sameRank = alternatives.some(candidate => rowOf(candidate.from) === rowOf(move.from));
          if (!sameFile) disambiguation = squareName(move.from)[0];
          else if (!sameRank) disambiguation = squareName(move.from)[1];
          else disambiguation = squareName(move.from);
        }
        san = type.toUpperCase() + disambiguation + (capture ? "x" : "") + squareName(move.to);
      }
    }
    const next = applyMove(state, move);
    if (isInCheck(next, next.turn)) san += generateMoves(next).length ? "+" : "#";
    return san;
  }

  function positionKey(state) {
    let enPassant = "-";
    if (state.enPassant != null && generateMoves(state).some(move => move.enPassant)) {
      enPassant = squareName(state.enPassant);
    }
    const castling = ["wk", "wq", "bk", "bq"].map(key => state.castling[key] ? key : "").join("") || "-";
    return state.board.map(piece => piece || "--").join("") + " " + state.turn + " " + castling + " " + enPassant;
  }

  function isInsufficientMaterial(state) {
    const pieces = [];
    state.board.forEach((piece, index) => {
      if (piece && typeOf(piece) !== "k") pieces.push({ piece, index });
    });
    if (!pieces.length) return true;
    if (pieces.some(({ piece }) => ["p", "r", "q"].includes(typeOf(piece)))) return false;
    if (pieces.length === 1) return true;
    if (pieces.every(({ piece }) => typeOf(piece) === "b")) {
      const colors = new Set(pieces.map(({ index }) => (rowOf(index) + colOf(index)) % 2));
      return colors.size === 1;
    }
    return false;
  }

  function getOutcome(state, repetition = 1) {
    const moves = generateMoves(state);
    const check = isInCheck(state, state.turn);
    if (!moves.length) {
      if (check) {
        const winner = other(state.turn);
        return { over: true, winner, reason: "checkmate", check: true };
      }
      return { over: true, winner: null, reason: "stalemate", check: false };
    }
    if (state.halfmove >= 100) return { over: true, winner: null, reason: "fifty-move", check };
    if (repetition >= 3) return { over: true, winner: null, reason: "repetition", check };
    if (isInsufficientMaterial(state)) return { over: true, winner: null, reason: "material", check };
    return { over: false, winner: null, reason: check ? "check" : null, check };
  }

  class ChessGame {
    constructor(state = createInitialState()) {
      this.reset(state);
    }

    reset(state = createInitialState()) {
      this.state = cloneState(state);
      this.history = [];
      this.positions = [positionKey(this.state)];
    }

    getMoves(from = null) {
      const moves = generateMoves(this.state);
      return from == null ? moves : moves.filter(move => move.from === from);
    }

    move(from, to, promotion = "q") {
      const legalMoves = generateMoves(this.state);
      const candidates = legalMoves.filter(move => move.from === from && move.to === to &&
        (!move.promotion || move.promotion === promotion));
      if (!candidates.length) throw new Error("Illegal move");
      const move = candidates[0];
      const played = { ...move, san: toSan(this.state, move, legalMoves) };
      this.history.push({ state: this.state, move: played });
      this.state = applyMove(this.state, move);
      this.positions.push(positionKey(this.state));
      return played;
    }

    undo() {
      const entry = this.history.pop();
      if (!entry) return null;
      this.state = entry.state;
      this.positions.pop();
      return entry.move;
    }

    getStatus() {
      const current = positionKey(this.state);
      const repetition = this.positions.filter(key => key === current).length;
      return getOutcome(this.state, repetition);
    }
  }

  function evaluate(state) {
    let score = 0;
    state.board.forEach((piece, index) => {
      if (!piece) return;
      const color = colorOf(piece);
      const type = typeOf(piece);
      const row = rowOf(index);
      const col = colOf(index);
      const centerDistance = Math.abs(3.5 - row) + Math.abs(3.5 - col);
      let positional = 0;
      if (type === "p") {
        const advancement = color === "w" ? 6 - row : row - 1;
        positional = advancement * 5 + Math.max(0, 4 - centerDistance) * 2;
      } else if (type === "n" || type === "b") {
        positional = Math.max(0, 4 - centerDistance) * 5;
      }
      const value = VALUES[type] + positional;
      score += color === "w" ? value : -value;
    });
    return score;
  }

  function orderedMoves(state, moves) {
    return moves.map(move => {
      const victim = move.captured ? VALUES[typeOf(move.captured)] : 0;
      const attacker = VALUES[typeOf(move.piece)];
      const promotion = move.promotion ? VALUES[move.promotion] : 0;
      return { move, order: victim * 10 - attacker + promotion };
    }).sort((a, b) => b.order - a.order).map(entry => entry.move);
  }

  function search(state, depth, alpha, beta, ply = 0) {
    const moves = generateMoves(state);
    if (!moves.length) {
      if (!isInCheck(state, state.turn)) return 0;
      return state.turn === "w" ? -MATE + ply : MATE - ply;
    }
    if (depth <= 0) return evaluate(state);
    if (state.turn === "w") {
      let value = -Infinity;
      for (const move of orderedMoves(state, moves)) {
        value = Math.max(value, search(applyMove(state, move), depth - 1, alpha, beta, ply + 1));
        alpha = Math.max(alpha, value);
        if (alpha >= beta) break;
      }
      return value;
    }
    let value = Infinity;
    for (const move of orderedMoves(state, moves)) {
      value = Math.min(value, search(applyMove(state, move), depth - 1, alpha, beta, ply + 1));
      beta = Math.min(beta, value);
      if (alpha >= beta) break;
    }
    return value;
  }

  function chooseComputerMove(state, difficulty = "easy", random = Math.random) {
    const moves = orderedMoves(state, generateMoves(state));
    if (!moves.length) return null;
    const depth = difficulty === "medium" ? 2 : 1;
    const scored = moves.map(move => ({
      move,
      score: search(applyMove(state, move), depth - 1, -Infinity, Infinity, 1)
    }));
    const best = state.turn === "w"
      ? Math.max(...scored.map(entry => entry.score))
      : Math.min(...scored.map(entry => entry.score));
    const tolerance = difficulty === "easy" ? 70 : 0;
    const candidates = scored.filter(entry => state.turn === "w"
      ? entry.score >= best - tolerance
      : entry.score <= best + tolerance);
    const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
    return candidates[index].move;
  }

  function perft(state, depth) {
    if (depth === 0) return 1;
    return generateMoves(state).reduce((total, move) => total + perft(applyMove(state, move), depth - 1), 0);
  }

  return {
    ChessGame,
    applyMove,
    chooseComputerMove,
    cloneState,
    createInitialState,
    evaluate,
    generateMoves,
    getOutcome,
    isInCheck,
    isInsufficientMaterial,
    isSquareAttacked,
    perft,
    positionKey,
    squareIndex,
    squareName,
    toSan
  };
});
