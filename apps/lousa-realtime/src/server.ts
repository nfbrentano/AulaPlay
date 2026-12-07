import type * as Party from "partykit/server";
import { RoomEngine, type RoomTransport } from "./room-engine.js";

export default class LousaRealtimeServer implements Party.Server {
  private readonly engine: RoomEngine;

  constructor(readonly room: Party.Room) {
    const transport: RoomTransport = {
      send: (connectionId, serializedMessage) => {
        const conn = this.room.getConnection(connectionId);
        conn?.send(serializedMessage);
      },
      close: (connectionId, code, reason) => {
        const conn = this.room.getConnection(connectionId);
        conn?.close(code, reason);
      },
    };

    this.engine = new RoomEngine({
      pin: room.id,
      transport,
    });
  }

  async onConnect(): Promise<void> {
    if (this.engine.isExpired()) {
      this.engine.purgeAndClose();
      return;
    }
    await this.room.storage.setAlarm(this.engine.getNextExpirationMs());
  }

  async onMessage(
    message: string | ArrayBuffer,
    sender: Party.Connection,
  ): Promise<void> {
    const rawText =
      typeof message === "string"
        ? message
        : new TextDecoder().decode(message);
    this.engine.handleRawMessage(sender.id, rawText);
    if (!this.engine.isClosed()) {
      await this.room.storage.setAlarm(this.engine.getNextExpirationMs());
    }
  }

  onClose(connection: Party.Connection): void {
    this.engine.handleDisconnect(connection.id);
  }

  onAlarm(): void {
    if (this.engine.isExpired()) {
      this.engine.purgeAndClose();
    }
  }
}

LousaRealtimeServer satisfies Party.Worker;
