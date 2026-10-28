/** What usually listens on a port that no browser can talk to. */
const OTHERS: Record<number, string> = {
  22: "SSH", 25: "SMTP", 1433: "SQL Server", 1521: "Oracle", 1883: "MQTT", 2181: "ZooKeeper", 3306: "MySQL", 5432: "PostgreSQL", 5672: "RabbitMQ", 6379: "Redis", 9042: "Cassandra",
  9092: "Kafka", 9229: "Node's debugger", 11211: "Memcached", 26257: "CockroachDB", 27017: "MongoDB", 50051: "gRPC",
};

export const notWeb = (port: number): string | undefined => OTHERS[port];

/** Where a port of a workspace is on this machine, as one would paste it. */
export const address = (port: number, localPort: number): string => `${notWeb(port) ? "" : "http://"}localhost:${localPort}`;

/** The port, if a link leads to the machine it is printed on. In a workspace's terminal that is the workspace. */
export function ownPort(link: string): number | undefined {
  const url = URL.parse(link);
  if (!url || !/^https?:$/.test(url.protocol) || !/^(localhost|.+\.localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1?\])$/.test(url.hostname)) return undefined;
  return Number(url.port) || (url.protocol === "https:" ? 443 : 80);
}
