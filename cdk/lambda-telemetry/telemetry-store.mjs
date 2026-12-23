/* The tables the telemetry Lambda uses: the store telemetry-core.mjs
 * asks for. It writes events and only reads the license table.
 *
 *   Events table    putEvent: one item per event, never overwritten
 *   License table   byDevice index → USE#<key>#<device> rows → the
 *                   license keys a device has exported with;
 *                   LICENSE#<key> → the license */
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";

export function createTelemetryStore(
  { eventsTable, licenseTable },
  client = new DynamoDBClient({}),
) {
  const db = DynamoDBDocumentClient.from(client, {
    marshallOptions: { removeUndefinedValues: true },
  });

  return {
    async putEvent(item) {
      try {
        await db.send(
          new PutCommand({
            TableName: eventsTable,
            Item: item,
            ConditionExpression: "attribute_not_exists(pk)",
          }),
        );
        return "stored";
      } catch (error) {
        if (error?.name === "ConditionalCheckFailedException") return "duplicate";
        throw error;
      }
    },

    async licensesForDevice(device) {
      const { Items = [] } = await db.send(
        new QueryCommand({
          TableName: licenseTable,
          IndexName: "byDevice",
          KeyConditionExpression: "device = :d",
          ExpressionAttributeValues: { ":d": device },
        }),
      );
      return [...new Set(Items.map((item) => item.licenseKey).filter(Boolean))];
    },

    async getLicense(key) {
      const { Item } = await db.send(
        new GetCommand({ TableName: licenseTable, Key: { pk: `LICENSE#${key}` } }),
      );
      return Item ?? null;
    },
  };
}
