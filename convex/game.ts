import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

// Standard 52-card deck
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUITS = ["♠", "♥", "♦", "♣"];

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

function shuffleDeck(deck: any[]) {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export const startGame = mutation({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, args) => {
    const room = await ctx.db.get(args.roomId);
    if (!room || room.state !== "lobby") {
      throw new Error("Cannot start game");
    }

    const players = await ctx.db
      .query("players")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .collect();

    if (players.length < 2) {
      throw new Error("Need at least 2 players to start");
    }

    // Create and shuffle deck
    const deck = shuffleDeck(createDeck());
    
    // Distribute cards equally
    const cardsPerPlayer = Math.floor(52 / players.length);
    const extraCards = 52 % players.length;

    // Create game
    const gameId = await ctx.db.insert("games", {
      roomId: args.roomId,
      currentPlayerId: players[0]._id,
      turnOrder: players.map(p => p._id),
      currentTurnIndex: 0,
      pileSize: 0,
      state: "active",
    });

    // Distribute cards to players
    let cardIndex = 0;
    for (let i = 0; i < players.length; i++) {
      const playerCardCount = cardsPerPlayer + (i < extraCards ? 1 : 0);
      const playerCards = deck.slice(cardIndex, cardIndex + playerCardCount);
      cardIndex += playerCardCount;

      await ctx.db.insert("hands", {
        gameId,
        playerId: players[i]._id,
        cards: playerCards,
      });
    }

    // Update room state
    await ctx.db.patch(args.roomId, { state: "in-game" });

    return gameId;
  },
});

export const getCurrentGame = query({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("games")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .order("desc")
      .first();
  },
});

export const getPlayerHand = query({
  args: { 
    gameId: v.id("games"),
    playerId: v.id("players"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("hands")
      .withIndex("by_game_and_player", (q) => 
        q.eq("gameId", args.gameId).eq("playerId", args.playerId)
      )
      .unique();
  },
});

export const getGameMoves = query({
  args: { gameId: v.id("games") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("moves")
      .withIndex("by_game", (q) => q.eq("gameId", args.gameId))
      .order("desc")
      .take(10);
  },
});

export const playCards = mutation({
  args: {
    gameId: v.id("games"),
    playerId: v.id("players"),
    cardIndices: v.array(v.number()),
    calledRank: v.string(),
  },
  handler: async (ctx, args) => {
    const game = await ctx.db.get(args.gameId);
    if (!game || game.state !== "active" || game.currentPlayerId !== args.playerId) {
      throw new Error("Not your turn");
    }

    const hand = await ctx.db
      .query("hands")
      .withIndex("by_game_and_player", (q) => 
        q.eq("gameId", args.gameId).eq("playerId", args.playerId)
      )
      .unique();

    if (!hand) {
      throw new Error("Hand not found");
    }

    const player = await ctx.db.get(args.playerId);
    if (!player) {
      throw new Error("Player not found");
    }

    // Get the played cards
    const playedCards = args.cardIndices.map(index => hand.cards[index]);
    
    // Remove played cards from hand
    const newCards = hand.cards.filter((_, index) => !args.cardIndices.includes(index));
    await ctx.db.patch(hand._id, { cards: newCards });

    // Record the move
    await ctx.db.insert("moves", {
      gameId: args.gameId,
      playerId: args.playerId,
      playerName: player.name,
      cardCount: playedCards.length,
      calledRank: args.calledRank,
      actualCards: playedCards,
      timestamp: Date.now(),
    });

    // Update game state
    const newPileSize = game.pileSize + playedCards.length;
    const nextTurnIndex = (game.currentTurnIndex + 1) % game.turnOrder.length;
    
    await ctx.db.patch(args.gameId, {
      pileSize: newPileSize,
      currentTurnIndex: nextTurnIndex,
      currentPlayerId: game.turnOrder[nextTurnIndex],
      lastCall: {
        playerId: args.playerId,
        playerName: player.name,
        cardCount: playedCards.length,
        calledRank: args.calledRank,
      },
    });

    // Check for win condition
    if (newCards.length === 0) {
      await ctx.db.patch(args.gameId, {
        winner: args.playerId,
        state: "finished",
      });
      
      const room = await ctx.db.get(game.roomId);
      if (room) {
        await ctx.db.patch(room._id, { state: "finished" });
      }
    }
  },
});

export const callBluff = mutation({
  args: {
    gameId: v.id("games"),
    callerId: v.id("players"),
  },
  handler: async (ctx, args) => {
    const game = await ctx.db.get(args.gameId);
    if (!game || game.state !== "active" || !game.lastCall) {
      throw new Error("Cannot call bluff");
    }

    const caller = await ctx.db.get(args.callerId);
    if (!caller) {
      throw new Error("Caller not found");
    }

    // Get the last move
    const lastMove = await ctx.db
      .query("moves")
      .withIndex("by_game", (q) => q.eq("gameId", args.gameId))
      .order("desc")
      .first();

    if (!lastMove) {
      throw new Error("No move to challenge");
    }

    // Check if the call was a bluff
    const actualCardsOfCalledRank = lastMove.actualCards.filter(
      card => card.rank === lastMove.calledRank
    ).length;
    const wasBluff = actualCardsOfCalledRank !== lastMove.cardCount;

    // Record the bluff call
    await ctx.db.insert("bluffCalls", {
      gameId: args.gameId,
      callerId: args.callerId,
      callerName: caller.name,
      targetMoveId: lastMove._id,
      wasBluff,
      timestamp: Date.now(),
    });

    // Determine who picks up the pile
    const loserPlayerId = wasBluff ? lastMove.playerId : args.callerId;
    
    // Get all cards from the pile (all moves since last bluff call)
    const allMoves = await ctx.db
      .query("moves")
      .withIndex("by_game", (q) => q.eq("gameId", args.gameId))
      .collect();

    const pileCards = allMoves.flatMap(move => move.actualCards);

    // Add pile cards to loser's hand
    const loserHand = await ctx.db
      .query("hands")
      .withIndex("by_game_and_player", (q) => 
        q.eq("gameId", args.gameId).eq("playerId", loserPlayerId)
      )
      .unique();

    if (loserHand) {
      await ctx.db.patch(loserHand._id, {
        cards: [...loserHand.cards, ...pileCards],
      });
    }

    // Reset pile and set next turn to the loser
    const loserTurnIndex = game.turnOrder.indexOf(loserPlayerId);
    await ctx.db.patch(args.gameId, {
      pileSize: 0,
      currentTurnIndex: loserTurnIndex,
      currentPlayerId: loserPlayerId,
      lastCall: undefined,
      state: "active",
    });

    // Delete all moves (pile is now empty)
    for (const move of allMoves) {
      await ctx.db.delete(move._id);
    }
  },
});

export const getBluffCalls = query({
  args: { gameId: v.id("games") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("bluffCalls")
      .withIndex("by_game", (q) => q.eq("gameId", args.gameId))
      .order("desc")
      .take(5);
  },
});

export const getPlayerHandCounts = query({
  args: { gameId: v.id("games") },
  handler: async (ctx, args) => {
    const hands = await ctx.db
      .query("hands")
      .withIndex("by_game_and_player", (q) => q.eq("gameId", args.gameId))
      .collect();
    
    const counts: Record<string, number> = {};
    for (const hand of hands) {
      counts[hand.playerId] = hand.cards.length;
    }
    return counts;
  },
});
