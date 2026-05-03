import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { JoinRoom } from "./components/JoinRoom";
import { GameLobby } from "./components/GameLobby";
import { GamePlay } from "./components/GamePlay";
import { Toaster } from "sonner";
import { Id } from "../convex/_generated/dataModel";

export default function App() {
  const [roomId, setRoomId] = useState<Id<"rooms"> | null>(null);
  const [playerId, setPlayerId] = useState<Id<"players"> | null>(null);

  // Remove unused room query
  const currentGame = useQuery(
    api.game.getCurrentGame,
    roomId ? { roomId } : "skip"
  );

  const handleJoinRoom = (newRoomId: Id<"rooms">, newPlayerId: Id<"players">) => {
    setRoomId(newRoomId);
    setPlayerId(newPlayerId);
  };

  const handleLeaveRoom = () => {
    setRoomId(null);
    setPlayerId(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <h1 className="text-2xl font-bold text-gray-900">Bluff Card Game</h1>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {!roomId ? (
          <JoinRoom onJoinRoom={handleJoinRoom} />
        ) : currentGame?.state === "active" ? (
          <GamePlay
            roomId={roomId}
            playerId={playerId!}
            gameId={currentGame._id}
            onLeaveRoom={handleLeaveRoom}
          />
        ) : (
          <GameLobby
            roomId={roomId}
            playerId={playerId!}
            onLeaveRoom={handleLeaveRoom}
          />
        )}
      </main>

      <Toaster />
    </div>
  );
}
