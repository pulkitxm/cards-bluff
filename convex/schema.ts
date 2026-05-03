import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

const applicationTables = {
  rooms: defineTable({
    code: v.string(),
    password: v.optional(v.string()),
    hostPlayerId: v.id("players"),
    state: v.union(v.literal("lobby"), v.literal("in-game"), v.literal("finished")),
    maxPlayers: v.number(),
    createdAt: v.number(),
  }).index("by_code", ["code"]),

  players: defineTable({
    roomId: v.union(v.id("rooms"), v.string()), // Allow string temporarily during creation
    name: v.string(),
    isHost: v.boolean(),
    joinedAt: v.number(),
  }).index("by_room", ["roomId"]),

  games: defineTable({
    roomId: v.id("rooms"),
    currentPlayerId: v.id("players"),
    turnOrder: v.array(v.id("players")),
    currentTurnIndex: v.number(),
    pileSize: v.number(),
    lastCall: v.optional(v.object({
      playerId: v.id("players"),
      playerName: v.string(),
      cardCount: v.number(),
      calledRank: v.string(),
    })),
    winner: v.optional(v.id("players")),
    state: v.union(v.literal("active"), v.literal("bluff-called"), v.literal("finished")),
  }).index("by_room", ["roomId"]),

  hands: defineTable({
    gameId: v.id("games"),
    playerId: v.id("players"),
    cards: v.array(v.object({
      rank: v.string(),
      suit: v.string(),
    })),
  }).index("by_game_and_player", ["gameId", "playerId"]),

  moves: defineTable({
    gameId: v.id("games"),
    playerId: v.id("players"),
    playerName: v.string(),
    cardCount: v.number(),
    calledRank: v.string(),
    actualCards: v.array(v.object({
      rank: v.string(),
      suit: v.string(),
    })),
    timestamp: v.number(),
  }).index("by_game", ["gameId"]),

  bluffCalls: defineTable({
    gameId: v.id("games"),
    callerId: v.id("players"),
    callerName: v.string(),
    targetMoveId: v.id("moves"),
    wasBluff: v.boolean(),
    timestamp: v.number(),
  }).index("by_game", ["gameId"]),
};

export default defineSchema({
  ...authTables,
  ...applicationTables,
});
