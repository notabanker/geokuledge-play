"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../chess-engine.js");

const index = E.squareIndex;

function emptyState(turn = "w") {
  return {
    board: Array(64).fill(null),
    turn,
    castling: { wk: false, wq: false, bk: false, bq: false },
    enPassant: null,
    halfmove: 0,
    fullmove: 1
  };
}

function put(state, square, piece) {
  state.board[index(square)] = piece;
}

function play(game, moves) {
  return moves.map(([from, to, promotion]) => game.move(index(from), index(to), promotion));
}

function fromFen(fen) {
  const [placement, turn, castling, enPassant, halfmove, fullmove] = fen.split(" ");
  const state = emptyState(turn);
  const rows = placement.split("/");
  rows.forEach((row, rowIndex) => {
    let col = 0;
    for (const token of row) {
      if (/\d/.test(token)) {
        col += Number(token);
      } else {
        const color = token === token.toUpperCase() ? "w" : "b";
        state.board[rowIndex * 8 + col] = color + token.toLowerCase();
        col++;
      }
    }
  });
  state.castling = {
    wk: castling.includes("K"),
    wq: castling.includes("Q"),
    bk: castling.includes("k"),
    bq: castling.includes("q")
  };
  state.enPassant = enPassant === "-" ? null : index(enPassant);
  state.halfmove = Number(halfmove);
  state.fullmove = Number(fullmove);
  return state;
}

test("initial position matches standard perft counts", () => {
  const state = E.createInitialState();
  assert.equal(E.perft(state, 1), 20);
  assert.equal(E.perft(state, 2), 400);
  assert.equal(E.perft(state, 3), 8902);
});

test("castling and tactical perft position matches standard counts", () => {
  const state = fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1");
  assert.equal(E.perft(state, 1), 48);
  assert.equal(E.perft(state, 2), 2039);
});

test("en passant perft position matches standard counts", () => {
  const state = fromFen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1");
  assert.equal(E.perft(state, 1), 14);
  assert.equal(E.perft(state, 2), 191);
  assert.equal(E.perft(state, 3), 2812);
});

test("promotion perft position matches standard counts", () => {
  const state = fromFen("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1");
  assert.equal(E.perft(state, 1), 6);
  assert.equal(E.perft(state, 2), 264);
});

test("pawn double move sets en passant and rejects illegal moves", () => {
  const game = new E.ChessGame();
  const move = game.move(index("e2"), index("e4"));
  assert.equal(move.doublePawn, true);
  assert.equal(game.state.enPassant, index("e3"));
  assert.equal(game.state.board[index("e4")], "wp");
  assert.equal(game.state.board[index("e2")], null);
  assert.equal(game.state.turn, "b");
  assert.throws(() => game.move(index("e7"), index("e4")), /Illegal move/);
  assert.throws(() => game.move(index("e4"), index("e6")), /Illegal move/);
});

test("fool's mate ends the game with checkmate", () => {
  const game = new E.ChessGame();
  const moves = play(game, [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]);
  assert.deepEqual(moves.map(move => move.san), ["f3", "e5", "g4", "Qh4#"]);
  assert.deepEqual(game.getStatus(), { over: true, winner: "b", reason: "checkmate", check: true });
});

test("king-side and queen-side castling move both pieces", () => {
  for (const side of ["K", "Q"]) {
    const state = emptyState();
    put(state, "e1", "wk");
    put(state, "a1", "wr");
    put(state, "h1", "wr");
    put(state, "a8", "bk");
    state.castling.wk = true;
    state.castling.wq = true;
    const game = new E.ChessGame(state);
    const target = side === "K" ? "g1" : "c1";
    const move = game.move(index("e1"), index(target));
    assert.equal(move.castle, side);
    assert.equal(game.state.board[index(target)], "wk");
    assert.equal(game.state.board[index(side === "K" ? "f1" : "d1")], "wr");
    assert.equal(game.state.board[index(side === "K" ? "h1" : "a1")], null);
    assert.equal(game.state.castling.wk, false);
    assert.equal(game.state.castling.wq, false);
  }
});

test("castling through an attacked square is forbidden", () => {
  const state = emptyState();
  put(state, "e1", "wk");
  put(state, "h1", "wr");
  put(state, "a8", "bk");
  put(state, "f8", "br");
  state.castling.wk = true;
  const moves = E.generateMoves(state);
  assert.equal(moves.some(move => move.castle === "K"), false);
});

test("en passant captures the pawn behind the target square", () => {
  const game = new E.ChessGame();
  play(game, [["e2", "e4"], ["a7", "a6"], ["e4", "e5"], ["d7", "d5"]]);
  const move = game.move(index("e5"), index("d6"));
  assert.equal(move.enPassant, true);
  assert.equal(move.captured, "bp");
  assert.equal(game.state.board[index("d6")], "wp");
  assert.equal(game.state.board[index("d5")], null);
});

test("promotion supports underpromotion", () => {
  const state = emptyState();
  put(state, "h1", "wk");
  put(state, "h8", "bk");
  put(state, "a7", "wp");
  const game = new E.ChessGame(state);
  const move = game.move(index("a7"), index("a8"), "n");
  assert.equal(move.san, "a8=N");
  assert.equal(game.state.board[index("a8")], "wn");
});

test("a pinned piece cannot expose its king", () => {
  const state = emptyState();
  put(state, "e1", "wk");
  put(state, "e2", "wr");
  put(state, "e8", "br");
  put(state, "a8", "bk");
  const moves = E.generateMoves(state).filter(move => move.from === index("e2"));
  assert.equal(moves.some(move => move.to === index("d2")), false);
  assert.equal(moves.some(move => move.to === index("e3")), true);
});

test("a king cannot move into an attacked square", () => {
  const state = emptyState();
  put(state, "e1", "wk");
  put(state, "a8", "bk");
  put(state, "d8", "br");
  const moves = E.generateMoves(state).filter(move => move.from === index("e1"));
  assert.equal(moves.some(move => move.to === index("d2")), false);
  assert.equal(moves.some(move => move.to === index("e2")), true);
});

test("stalemate and insufficient material are draws", () => {
  const stalemate = emptyState("b");
  put(stalemate, "h8", "bk");
  put(stalemate, "f7", "wk");
  put(stalemate, "g6", "wq");
  assert.equal(E.getOutcome(stalemate).reason, "stalemate");

  const bareKings = emptyState();
  put(bareKings, "a1", "wk");
  put(bareKings, "h8", "bk");
  assert.equal(E.getOutcome(bareKings).reason, "material");
  put(bareKings, "c3", "wb");
  assert.equal(E.getOutcome(bareKings).reason, "material");
  put(bareKings, "c3", "wr");
  assert.equal(E.getOutcome(bareKings).over, false);
});

test("threefold repetition is detected after reversible moves", () => {
  const game = new E.ChessGame();
  const cycle = [["g1", "f3"], ["g8", "f6"], ["f3", "g1"], ["f6", "g8"]];
  play(game, cycle);
  assert.equal(game.getStatus().over, false);
  play(game, cycle);
  assert.equal(game.getStatus().reason, "repetition");
  assert.equal(game.getStatus().over, true);
});

test("the fifty-move rule starts at one hundred halfmoves", () => {
  const state = emptyState();
  put(state, "a1", "wk");
  put(state, "h8", "bk");
  put(state, "a2", "wr");
  state.halfmove = 99;
  const game = new E.ChessGame(state);
  game.move(index("a2"), index("b2"));
  assert.equal(game.state.halfmove, 100);
  assert.equal(game.getStatus().reason, "fifty-move");
});

test("undo restores the board, turn, and repetition history", () => {
  const game = new E.ChessGame();
  const initialKey = E.positionKey(game.state);
  play(game, [["e2", "e4"], ["e7", "e5"]]);
  assert.equal(game.undo().san, "e5");
  assert.equal(game.state.turn, "b");
  assert.equal(game.state.board[index("e7")], "bp");
  assert.equal(game.undo().san, "e4");
  assert.equal(game.state.turn, "w");
  assert.equal(game.history.length, 0);
  assert.equal(game.positions.length, 1);
  assert.equal(E.positionKey(game.state), initialKey);
  assert.equal(game.undo(), null);
});

test("SAN disambiguates rooks on the same rank", () => {
  const state = emptyState();
  put(state, "a1", "wk");
  put(state, "e8", "bk");
  put(state, "a3", "wr");
  put(state, "h3", "wr");
  const moves = E.generateMoves(state);
  const left = moves.find(move => move.from === index("a3") && move.to === index("d3"));
  const right = moves.find(move => move.from === index("h3") && move.to === index("d3"));
  assert.equal(E.toSan(state, left, moves), "Rad3");
  assert.equal(E.toSan(state, right, moves), "Rhd3");
});

test("the computer returns a legal move and takes a free queen", () => {
  const state = emptyState("b");
  put(state, "a8", "bk");
  put(state, "h1", "wk");
  put(state, "a7", "br");
  put(state, "d7", "wq");
  const move = E.chooseComputerMove(state, "easy", () => 0);
  assert.equal(move.from, index("a7"));
  assert.equal(move.to, index("d7"));
  assert.equal(move.captured, "wq");
  assert.ok(E.generateMoves(state).some(candidate => candidate.from === move.from && candidate.to === move.to));
});
