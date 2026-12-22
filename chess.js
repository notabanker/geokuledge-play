(function () {
  "use strict";

  const { ChessGame, chooseComputerMove, squareIndex, squareName } = window.ChessEngine;
  const $ = id => document.getElementById(id);
  const boardElement = $("board");
  const promotionElement = $("promotion");
  const game = new ChessGame();
  const squares = [];
  const GLYPHS = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
  const PIECE_NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  const COLOR_NAMES = { w: "white", b: "black" };
  let selected = null;
  let focusIndex = squareIndex("e2");
  let thinking = false;
  let aiVersion = 0;
  let pendingPromotion = null;
  let renderedHistory = null;
  let renderedMoveCount = 0;

  function buildBoard() {
    for (let index = 0; index < 64; index++) {
      const row = Math.floor(index / 8);
      const col = index % 8;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "square " + ((row + col) % 2 ? "dark" : "light");
      button.dataset.index = String(index);
      button.setAttribute("role", "gridcell");
      button.setAttribute("aria-rowindex", String(row + 1));
      button.setAttribute("aria-colindex", String(col + 1));
      button.tabIndex = index === focusIndex ? 0 : -1;

      const piece = document.createElement("span");
      piece.className = "piece";
      piece.setAttribute("aria-hidden", "true");
      button.appendChild(piece);

      if (col === 0) {
        const rank = document.createElement("span");
        rank.className = "coordinate rank";
        rank.textContent = String(8 - row);
        rank.setAttribute("aria-hidden", "true");
        button.appendChild(rank);
      }
      if (row === 7) {
        const file = document.createElement("span");
        file.className = "coordinate file";
        file.textContent = "abcdefgh"[col];
        file.setAttribute("aria-hidden", "true");
        button.appendChild(file);
      }
      squares.push(button);
      boardElement.appendChild(button);
    }
  }

  function updateTabStops() {
    squares.forEach((square, index) => { square.tabIndex = index === focusIndex ? 0 : -1; });
  }

  function statusText(status) {
    if (status.over) {
      if (status.reason === "checkmate") {
        if ($("mode").value === "computer") return status.winner === "w" ? "Checkmate — you win!" : "Checkmate — computer wins";
        return "Checkmate — " + COLOR_NAMES[status.winner] + " wins";
      }
      const draws = {
        stalemate: "Draw — stalemate",
        "fifty-move": "Draw — fifty-move rule",
        repetition: "Draw — threefold repetition",
        material: "Draw — insufficient material"
      };
      return draws[status.reason] || "Draw";
    }
    if (thinking) return "Computer is thinking…";
    if ($("mode").value === "computer") {
      if (status.check) return game.state.turn === "w" ? "Your king is in check" : "Computer is in check";
      return game.state.turn === "w" ? "Your turn" : "Computer’s turn";
    }
    const turn = game.state.turn === "w" ? "White" : "Black";
    return turn + " to move" + (status.check ? " — check" : "");
  }

  function renderCaptured(container, color) {
    const captured = game.history.filter(entry => entry.move.captured && entry.move.captured[0] === color);
    container.replaceChildren();
    for (const entry of captured) {
      const span = document.createElement("span");
      span.textContent = GLYPHS[entry.move.captured[1]];
      span.setAttribute("aria-hidden", "true");
      container.appendChild(span);
    }
    const capturingColor = color === "b" ? "White" : "Black";
    const names = captured.map(entry => COLOR_NAMES[color] + " " + PIECE_NAMES[entry.move.captured[1]]);
    container.setAttribute("aria-label", "Pieces captured by " + capturingColor + (names.length ? ": " + names.join(", ") : ""));
  }

  function renderHistory() {
    const signature = game.history.map(entry => entry.move.san).join("|");
    if (signature === renderedHistory) return;
    const previousCount = renderedMoveCount;
    renderedHistory = signature;
    renderedMoveCount = game.history.length;
    $("history").replaceChildren();
    for (let index = 0; index < game.history.length; index += 2) {
      const item = document.createElement("li");
      if (index + 2 >= game.history.length) item.className = "latest";
      const number = document.createElement("span");
      number.className = "move-number";
      number.textContent = Math.floor(index / 2) + 1 + ".";
      const white = document.createElement("span");
      white.className = "move-san";
      white.textContent = game.history[index].move.san;
      const black = document.createElement("span");
      black.className = "move-san";
      black.textContent = game.history[index + 1] ? game.history[index + 1].move.san : "";
      item.append(number, white, black);
      $("history").appendChild(item);
    }
    $("empty-history").hidden = game.history.length > 0;
    $("history").hidden = game.history.length === 0;
    $("move-count").textContent = String(game.history.length);
    if (game.history.length > previousCount) $("history").scrollTop = $("history").scrollHeight;
  }

  function render() {
    const status = game.getStatus();
    const legalMoves = game.getMoves();
    const targets = new Map();
    if (selected != null) {
      for (const move of legalMoves) {
        if (move.from !== selected) continue;
        const capture = !!(move.captured || game.state.board[move.to]);
        targets.set(move.to, { capture: capture || (targets.get(move.to) || {}).capture });
      }
    }
    const lastMove = game.history.length ? game.history[game.history.length - 1].move : null;
    const checkedKing = status.check ? game.state.board.indexOf(game.state.turn + "k") : -1;
    const interactive = !thinking && !status.over && !pendingPromotion &&
      ($("mode").value === "local" || game.state.turn === "w");

    squares.forEach((square, index) => {
      const piece = game.state.board[index];
      const pieceElement = square.querySelector(".piece");
      pieceElement.textContent = piece ? GLYPHS[piece[1]] : "";
      pieceElement.className = "piece" + (piece ? " " + COLOR_NAMES[piece[0]] : "");
      const target = targets.get(index);
      square.classList.toggle("selected", index === selected);
      square.classList.toggle("last-move", !!lastMove && (index === lastMove.from || index === lastMove.to));
      square.classList.toggle("legal", !!target);
      square.classList.toggle("capture", !!target && target.capture);
      square.classList.toggle("check", index === checkedKing);
      square.setAttribute("aria-selected", String(index === selected));
      square.setAttribute("aria-disabled", String(!interactive));
      let label = squareName(index) + ", " + (piece ? COLOR_NAMES[piece[0]] + " " + PIECE_NAMES[piece[1]] : "empty");
      if (target) label += target.capture ? ", legal capture" : ", legal move";
      if (index === checkedKing) label += ", king in check";
      if (lastMove && (index === lastMove.from || index === lastMove.to)) label += ", last move";
      square.setAttribute("aria-label", label);
    });
    updateTabStops();

    $("status").textContent = statusText(status);
    $("mode-label").textContent = $("mode").value === "computer" ? "YOU VS COMPUTER" : "TWO PLAYERS";
    $("difficulty-setting").hidden = $("mode").value !== "computer";
    $("black-label").textContent = $("mode").value === "computer" ? "Computer" : "Player 2";
    $("white-label").textContent = $("mode").value === "computer" ? "You" : "Player 1";
    $("turn-marker").className = "turn-marker" + (game.state.turn === "b" ? " black" : "") + (thinking ? " thinking" : "");
    $("turn-marker").hidden = status.over;
    $("undo").disabled = game.history.length === 0 || !!pendingPromotion;
    $("hint").textContent = status.over
      ? "Start a new game or undo the last move."
      : thinking
        ? "The computer is choosing a move…"
        : pendingPromotion
          ? "Choose a promotion piece."
          : selected != null
            ? "Choose a highlighted square."
            : "Select a piece to see its legal moves.";
    renderCaptured($("captured-by-white"), "b");
    renderCaptured($("captured-by-black"), "w");
    renderHistory();
  }

  function canInteract() {
    return !thinking && !pendingPromotion && !game.getStatus().over &&
      ($("mode").value === "local" || game.state.turn === "w");
  }

  function closePromotion() {
    pendingPromotion = null;
    promotionElement.hidden = true;
  }

  function commitMove(from, to, promotion = "q") {
    try {
      game.move(from, to, promotion);
      selected = null;
      closePromotion();
      render();
      scheduleComputer();
    } catch (error) {
      closePromotion();
      selected = null;
      render();
      $("hint").textContent = "That move is not legal. Try another square.";
    }
  }

  function attemptMove(from, to, candidates) {
    if (candidates.some(move => move.promotion)) {
      pendingPromotion = { from, to };
      promotionElement.dataset.color = game.state.turn;
      promotionElement.hidden = false;
      render();
      promotionElement.querySelector("button[data-promotion]").focus();
      return;
    }
    commitMove(from, to);
  }

  function scheduleComputer() {
    if ($("mode").value !== "computer" || game.state.turn !== "b" || game.getStatus().over) return;
    thinking = true;
    const version = ++aiVersion;
    render();
    window.setTimeout(() => {
      if (version !== aiVersion) return;
      try {
        const move = chooseComputerMove(game.state, $("difficulty").value);
        if (move) game.move(move.from, move.to, move.promotion || "q");
        thinking = false;
        selected = null;
        render();
      } catch (error) {
        thinking = false;
        render();
        $("hint").textContent = "The computer could not move. Undo or start a new game.";
      }
    }, 280);
  }

  function resetGame() {
    aiVersion++;
    thinking = false;
    selected = null;
    closePromotion();
    game.reset();
    focusIndex = squareIndex("e2");
    render();
  }

  function undo() {
    if (!game.history.length) return;
    aiVersion++;
    thinking = false;
    closePromotion();
    let undone;
    if ($("mode").value === "computer") {
      do {
        undone = game.undo();
      } while (game.history.length && game.state.turn !== "w");
    } else {
      undone = game.undo();
    }
    selected = null;
    if (undone) focusIndex = undone.from;
    render();
  }

  boardElement.addEventListener("click", event => {
    const square = event.target.closest(".square");
    if (!square) return;
    const index = Number(square.dataset.index);
    focusIndex = index;
    if (!canInteract()) {
      updateTabStops();
      return;
    }
    if (selected != null) {
      const candidates = game.getMoves(selected).filter(move => move.to === index);
      if (candidates.length) {
        attemptMove(selected, index, candidates);
        return;
      }
    }
    const piece = game.state.board[index];
    if (piece && piece[0] === game.state.turn) selected = selected === index ? null : index;
    else selected = null;
    render();
  });

  boardElement.addEventListener("keydown", event => {
    const current = Number(document.activeElement.dataset.index);
    if (!Number.isInteger(current)) return;
    const row = Math.floor(current / 8);
    const col = current % 8;
    let next = current;
    if (event.key === "ArrowLeft" && col > 0) next = current - 1;
    else if (event.key === "ArrowRight" && col < 7) next = current + 1;
    else if (event.key === "ArrowUp" && row > 0) next = current - 8;
    else if (event.key === "ArrowDown" && row < 7) next = current + 8;
    else if (event.key === "Home") next = row * 8;
    else if (event.key === "End") next = row * 8 + 7;
    else return;
    event.preventDefault();
    focusIndex = next;
    updateTabStops();
    squares[next].focus();
  });

  boardElement.addEventListener("focusin", event => {
    const square = event.target.closest(".square");
    if (!square) return;
    focusIndex = Number(square.dataset.index);
    updateTabStops();
  });

  $("new-game").addEventListener("click", resetGame);
  $("undo").addEventListener("click", undo);
  $("mode").addEventListener("change", resetGame);
  $("promotion-cancel").addEventListener("click", () => {
    closePromotion();
    render();
    if (selected != null) squares[selected].focus();
  });

  promotionElement.querySelectorAll("button[data-promotion]").forEach(button => {
    button.addEventListener("click", () => {
      if (!pendingPromotion) return;
      commitMove(pendingPromotion.from, pendingPromotion.to, button.dataset.promotion);
    });
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && pendingPromotion) {
      closePromotion();
      render();
      if (selected != null) squares[selected].focus();
    }
  });

  buildBoard();
  resetGame();
})();
