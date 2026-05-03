import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import { Id } from "../../convex/_generated/dataModel";

interface GameLobbyProps {
  roomId: Id<"rooms">;
  playerId: Id<"players">;
  onLeaveRoom: () => void;
}

export function GameLobby({ roomId, playerId, onLeaveRoom }: GameLobbyProps) {
  const players = useQuery(api.rooms.getRoomPlayers, { roomId });
  const currentGame = useQuery(api.game.getCurrentGame, { roomId });
  
  const startGame = useMutation(api.game.startGame);
  const leaveRoom = useMutation(api.rooms.leaveRoom);

  const currentPlayer = players?.find(p => p._id === playerId);
  const isHost = currentPlayer?.isHost;

  const handleStartGame = async () => {
    if (!players || players.length < 2) {
      toast.error("Need at least 2 players to start");
      return;
    }

    try {
      await startGame({ roomId });
      toast.success("Game started!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to start game");
    }
  };

  const handleLeaveRoom = async () => {
    try {
      await leaveRoom({ playerId });
      onLeaveRoom();
    } catch (error) {
      toast.error("Failed to leave room");
    }
  };

  if (currentGame?.state === "finished") {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Game Finished!</h2>
            <p className="text-gray-600 mb-6">
              {currentGame.winner ? "Winner: Player" : "Game completed"}
            </p>
            <div className="space-y-3">
              {isHost && (
                <button
                  onClick={handleStartGame}
                  className="w-full bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition-colors"
                >
                  Start New Game
                </button>
              )}
              <button
                onClick={handleLeaveRoom}
                className="w-full bg-gray-600 text-white py-2 px-4 rounded-md hover:bg-gray-700 transition-colors"
              >
                Leave Room
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900">Game Lobby</h2>
          <button
            onClick={handleLeaveRoom}
            className="text-red-600 hover:text-red-700 font-medium"
          >
            Leave Room
          </button>
        </div>

        <div className="mb-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">
            Players ({players?.length || 0}/6)
          </h3>
          <div className="space-y-2">
            {players?.map((player, index) => (
              <div
                key={player._id}
                className={`flex items-center justify-between p-3 rounded-lg ${
                  player._id === playerId
                    ? "bg-blue-50 border border-blue-200"
                    : "bg-gray-50"
                }`}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center text-sm font-medium">
                    {index + 1}
                  </div>
                  <span className="font-medium text-gray-900">
                    {player.name}
                    {player._id === playerId && " (You)"}
                  </span>
                </div>
                {player.isHost && (
                  <span className="bg-yellow-100 text-yellow-800 text-xs font-medium px-2 py-1 rounded">
                    Host
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="border-t pt-6">
          {isHost ? (
            <div className="space-y-3">
              <button
                onClick={handleStartGame}
                disabled={!players || players.length < 2}
                className="w-full bg-green-600 text-white py-3 px-4 rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
              >
                {!players || players.length < 2
                  ? "Need at least 2 players"
                  : "Start Game"}
              </button>
              <p className="text-sm text-gray-500 text-center">
                As the host, you can start the game when ready
              </p>
            </div>
          ) : (
            <div className="text-center">
              <p className="text-gray-600">Waiting for host to start the game...</p>
            </div>
          )}
        </div>

        <div className="mt-6 bg-gray-50 rounded-lg p-4">
          <h4 className="font-medium text-gray-900 mb-2">Game Rules:</h4>
          <ul className="text-sm text-gray-600 space-y-1">
            <li>• Each player gets an equal share of the 52-card deck</li>
            <li>• On your turn, play 1+ cards and call their rank</li>
            <li>• You can lie about what cards you're playing!</li>
            <li>• Other players can call "Bluff" if they think you're lying</li>
            <li>• If caught bluffing, you take the pile. If not, the caller takes it</li>
            <li>• First player to empty their hand wins!</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
