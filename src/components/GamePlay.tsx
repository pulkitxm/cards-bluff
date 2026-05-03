import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { toast } from "sonner";
import { Id } from "../../convex/_generated/dataModel";

interface GamePlayProps {
  roomId: Id<"rooms">;
  playerId: Id<"players">;
  gameId: Id<"games">;
  onLeaveRoom: () => void;
}

const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

export function GamePlay({ roomId, playerId, gameId, onLeaveRoom }: GamePlayProps) {
  const [selectedCards, setSelectedCards] = useState<number[]>([]);
  const [selectedRank, setSelectedRank] = useState<string>("");
  const [showCallSelector, setShowCallSelector] = useState(false);

  const game = useQuery(api.game.getCurrentGame, { roomId });
  const players = useQuery(api.rooms.getRoomPlayers, { roomId });
  const hand = useQuery(api.game.getPlayerHand, { gameId, playerId });
  const moves = useQuery(api.game.getGameMoves, { gameId });
  const bluffCalls = useQuery(api.game.getBluffCalls, { gameId });
  const handCounts = useQuery(api.game.getPlayerHandCounts, { gameId });

  const playCards = useMutation(api.game.playCards);
  const callBluff = useMutation(api.game.callBluff);
  const leaveRoom = useMutation(api.rooms.leaveRoom);

  const isMyTurn = game?.currentPlayerId === playerId;
  const currentPlayer = players?.find(p => p._id === game?.currentPlayerId);

  const handleCardSelect = (index: number) => {
    if (!isMyTurn || showCallSelector) return;

    setSelectedCards(prev => 
      prev.includes(index) 
        ? prev.filter(i => i !== index)
        : [...prev, index]
    );
  };

  const handleConfirmSelection = () => {
    if (selectedCards.length === 0) {
      toast.error("Select at least one card");
      return;
    }
    setShowCallSelector(true);
  };

  const handlePlayCards = async () => {
    if (!selectedRank) {
      toast.error("Select a rank to call");
      return;
    }

    try {
      await playCards({
        gameId,
        playerId,
        cardIndices: selectedCards,
        calledRank: selectedRank,
      });
      
      setSelectedCards([]);
      setSelectedRank("");
      setShowCallSelector(false);
      toast.success("Cards played!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to play cards");
    }
  };

  const handleCallBluff = async () => {
    try {
      await callBluff({ gameId, callerId: playerId });
      toast.success("Bluff called!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to call bluff");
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

  const handleBackToSelection = () => {
    setShowCallSelector(false);
    setSelectedRank("");
  };

  if (game?.state === "finished") {
    const winner = players?.find(p => p._id === game.winner);
    return (
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-6 text-center">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Game Over!</h2>
          <p className="text-xl text-gray-600 mb-6">
            🎉 {winner?.name || "Someone"} wins! 🎉
          </p>
          <button
            onClick={handleLeaveRoom}
            className="bg-blue-600 text-white py-2 px-6 rounded-md hover:bg-blue-700 transition-colors"
          >
            Back to Lobby
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-lg p-4">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Bluff Game</h2>
            <p className="text-gray-600">
              Current Turn: <span className="font-medium">{currentPlayer?.name}</span>
              {isMyTurn && " (Your turn!)"}
            </p>
          </div>
          <button
            onClick={handleLeaveRoom}
            className="text-red-600 hover:text-red-700 font-medium"
          >
            Leave Game
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Center Pile & Game Info */}
        <div className="lg:col-span-2 space-y-6">
          {/* Center Pile */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Center Pile</h3>
            <div className="text-center">
              <div className="w-24 h-32 bg-gray-200 rounded-lg mx-auto mb-4 flex items-center justify-center">
                <span className="text-2xl font-bold text-gray-600">
                  {game?.pileSize || 0}
                </span>
              </div>
              {game?.lastCall && (
                <p className="text-gray-700">
                  <span className="font-medium">{game.lastCall.playerName}</span> played{" "}
                  <span className="font-bold">
                    {game.lastCall.cardCount} {game.lastCall.calledRank}
                    {game.lastCall.cardCount > 1 ? "s" : ""}
                  </span>
                </p>
              )}
            </div>
          </div>

          {/* Recent Moves */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Recent Moves</h3>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {moves?.map((move) => (
                <div key={move._id} className="flex justify-between items-center p-2 bg-gray-50 rounded">
                  <span className="font-medium">{move.playerName}</span>
                  <span className="text-gray-600">
                    {move.cardCount} {move.calledRank}{move.cardCount > 1 ? "s" : ""}
                  </span>
                </div>
              ))}
              {bluffCalls?.map((bluffCall) => (
                <div key={bluffCall._id} className="p-2 bg-red-50 rounded border border-red-200">
                  <span className="text-red-700 font-medium">
                    {bluffCall.callerName} called bluff! {bluffCall.wasBluff ? "Correct!" : "Wrong!"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Actions Panel */}
        <div className="space-y-6">
          {/* Player Actions */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Actions</h3>
            
            {!isMyTurn && game?.lastCall && (
              <button
                onClick={handleCallBluff}
                className="w-full bg-red-600 text-white py-2 px-4 rounded-md hover:bg-red-700 transition-colors mb-3"
              >
                Call Bluff!
              </button>
            )}

            {!isMyTurn && (
              <p className="text-gray-600 text-center">
                Waiting for {currentPlayer?.name}'s turn...
              </p>
            )}

            {isMyTurn && !showCallSelector && (
              <div className="space-y-3">
                <button
                  onClick={handleConfirmSelection}
                  disabled={selectedCards.length === 0}
                  className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Play {selectedCards.length} Card{selectedCards.length !== 1 ? "s" : ""}
                </button>
                <p className="text-sm text-gray-600 text-center">
                  Select cards from your hand below
                </p>
              </div>
            )}

            {isMyTurn && showCallSelector && (
              <div className="space-y-4">
                <p className="text-center font-medium">
                  You selected {selectedCards.length} card{selectedCards.length !== 1 ? "s" : ""}
                </p>
                <p className="text-center text-gray-600">What rank are you calling?</p>
                
                <div className="grid grid-cols-4 gap-2">
                  {RANKS.map((rank) => (
                    <button
                      key={rank}
                      onClick={() => setSelectedRank(rank)}
                      className={`py-2 px-3 rounded text-sm font-medium transition-colors ${
                        selectedRank === rank
                          ? "bg-blue-600 text-white"
                          : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                      }`}
                    >
                      {rank}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <button
                    onClick={handlePlayCards}
                    disabled={!selectedRank}
                    className="w-full bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Confirm Play
                  </button>
                  <button
                    onClick={handleBackToSelection}
                    className="w-full bg-gray-600 text-white py-2 px-4 rounded-md hover:bg-gray-700 transition-colors"
                  >
                    Back to Selection
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Player List */}
          <div className="bg-white rounded-lg shadow-lg p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Players</h3>
            <div className="space-y-2">
              {players?.map((player) => (
                <div
                  key={player._id}
                  className={`p-2 rounded ${
                    player._id === game?.currentPlayerId
                      ? "bg-blue-50 border border-blue-200"
                      : "bg-gray-50"
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-medium">
                      {player.name}
                      {player._id === playerId && " (You)"}
                    </span>
                    <span className="text-sm text-gray-600">
                      Cards: {handCounts?.[player._id] || 0}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Player Hand */}
      <div className="bg-white rounded-lg shadow-lg p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Your Hand ({hand?.cards.length || 0} cards)
        </h3>
        <div className="flex flex-wrap gap-2">
          {hand?.cards.map((card, index) => (
            <button
              key={index}
              onClick={() => handleCardSelect(index)}
              disabled={!isMyTurn || showCallSelector}
              className={`w-16 h-20 rounded border-2 flex flex-col items-center justify-center text-sm font-medium transition-all ${
                selectedCards.includes(index)
                  ? "border-blue-500 bg-blue-50 text-blue-700 transform -translate-y-2"
                  : "border-gray-300 bg-white text-gray-700 hover:border-gray-400"
              } ${
                !isMyTurn || showCallSelector
                  ? "opacity-50 cursor-not-allowed"
                  : "cursor-pointer hover:shadow-md"
              }`}
            >
              <span className="text-lg">{card.rank}</span>
              <span className="text-xs">{card.suit}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
