import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const createRoom = mutation({
  args: {
    playerName: v.string(),
    password: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Generate a 6-character room code
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    
    // Create player first
    const playerId = await ctx.db.insert("players", {
      roomId: "" as any, // Will be updated after room creation
      name: args.playerName,
      isHost: true,
      joinedAt: Date.now(),
    });

    // Create room with the actual player ID
    const roomId = await ctx.db.insert("rooms", {
      code,
      password: args.password,
      hostPlayerId: playerId,
      state: "lobby",
      maxPlayers: 6,
      createdAt: Date.now(),
    });

    // Update player with correct room ID
    await ctx.db.patch(playerId, { roomId });

    return { roomId, code, playerId };
  },
});

export const joinRoom = mutation({
  args: {
    code: v.string(),
    playerName: v.string(),
    password: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();

    if (!room) {
      throw new Error("Room not found");
    }

    if (room.password && room.password !== args.password) {
      throw new Error("Invalid password");
    }

    if (room.state !== "lobby") {
      throw new Error("Game already in progress");
    }

    const existingPlayers = await ctx.db
      .query("players")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .collect();

    if (existingPlayers.length >= room.maxPlayers) {
      throw new Error("Room is full");
    }

    const playerId = await ctx.db.insert("players", {
      roomId: room._id,
      name: args.playerName,
      isHost: false,
      joinedAt: Date.now(),
    });

    return { roomId: room._id, playerId };
  },
});

export const getRoomByCode = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();
  },
});

export const getRoomPlayers = query({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("players")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .collect();
  },
});

export const leaveRoom = mutation({
  args: { playerId: v.id("players") },
  handler: async (ctx, args) => {
    const player = await ctx.db.get(args.playerId);
    if (!player) return;

    // Handle the case where roomId might be a string during creation
    if (typeof player.roomId === "string") return;
    
    const room = await ctx.db.get(player.roomId);
    if (!room) return;

    // Delete the player
    await ctx.db.delete(args.playerId);

    // Check if this was the host
    if (player.isHost) {
      const remainingPlayers = await ctx.db
        .query("players")
        .withIndex("by_room", (q) => q.eq("roomId", room._id))
        .collect();

      if (remainingPlayers.length > 0) {
        // Make the first remaining player the host
        await ctx.db.patch(remainingPlayers[0]._id, { isHost: true });
        await ctx.db.patch(room._id, { hostPlayerId: remainingPlayers[0]._id });
      } else {
        // No players left, delete the room
        await ctx.db.delete(room._id);
      }
    }
  },
});
