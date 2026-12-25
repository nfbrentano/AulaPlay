import type { MessagesDictionary } from "@/lib/i18n";

/** Names of the values returned by `matchGameType`. */
export function gameTypeLabels(history: MessagesDictionary["history"]): Record<string, string> {
  return {
    team_battle: history.dynamicTeamBattle,
    classic: history.dynamicClassic,
    collective_challenge: history.dynamicCollective,
    tug_of_war: history.dynamicTugOfWar,
    memory_game: history.dynamicMemory,
    gameshow_quiz: history.dynamicGameshow,
    open_the_box: history.dynamicOpenBox,
    anagram: history.dynamicAnagram,
    speaking_cards: history.dynamicSpeaking,
    unjumble: history.dynamicUnjumble,
    flash_cards: history.dynamicFlashCards,
    spin_the_wheel: history.dynamicSpinWheel,
    qr_classic: history.dynamicQrClassic,
    qr_speed_quiz: history.dynamicQrSpeed,
    qr_crypto_hack: history.dynamicQrCrypto,
  };
}
