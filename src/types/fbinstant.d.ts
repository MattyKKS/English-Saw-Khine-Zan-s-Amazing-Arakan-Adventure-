// Minimal FBInstant type stubs for Facebook Instant Games SDK
// Full spec: https://developers.facebook.com/docs/games/instant-games/sdk/

declare namespace FBInstant {
  namespace player {
    function getName(): string | null;
    function getID(): string | null;
    function getSignedPlayerInfoAsync(requestPayload: string): Promise<{
      getPlayerID(): string;
      getSignature(): string;
    }>;
  }
  function initializeAsync(): Promise<void>;
  function startGameAsync(): Promise<void>;
  function setLoadingProgress(value: number): void;
}
