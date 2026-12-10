import { computed } from 'vue';
import { playerColor } from '../../../shared/palette';
import { useRoom } from '../stores/room';

/** Players by public id: a player's color is their place in the list. */
export function usePlayers() {
  const room = useRoom();
  const players = computed(() => room.view?.players ?? []);
  const index = computed(() => new Map(players.value.map((player, i) => [player.id, i])));

  const nameOf = (id: string | null) =>
    players.value.find((player) => player.id === id)?.name ?? '';
  const colorOf = (id: string | null) => playerColor(index.value.get(id ?? '') ?? 0);

  return { players, nameOf, colorOf };
}
