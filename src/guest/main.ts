/** Everything that runs inside a workspace starts here. */

import { connect } from "node:net";

const [command, ...args] = process.argv.slice(2);

switch (command) {
  case "guest": {
    const { Supervisor } = await import("./supervisor.ts");
    new Supervisor(JSON.parse(process.env.MINDHEAD_SPEC ?? "{}")).start();
    break;
  }
  case "connect": {
    // The controller's end of the link comes in through `exec -i`.
    const { SOCKET } = await import("./supervisor.ts");
    const deadline = Date.now() + 15_000;
    const dial = () => {
      const socket = connect(SOCKET);
      socket.once("connect", () => {
        socket.removeAllListeners("error");
        socket.on("error", () => process.exit(1));
        process.stdin.pipe(socket).pipe(process.stdout);
        socket.on("close", () => process.exit(0));
        process.stdin.on("end", () => socket.end());
      });
      socket.once("error", (err) => {
        if (Date.now() > deadline) {
          console.error(`the supervisor does not answer: ${err.message}`);
          process.exit(1);
        }
        setTimeout(dial, 150);
      });
    };
    dial();
    break;
  }
  case "gate": {
    const { startGate } = await import("./egress.ts");
    startGate({ policy: JSON.parse(process.env.MINDHEAD_EGRESS!), bind: process.env.MINDHEAD_GATE_IP! });
    process.on("SIGTERM", () => process.exit(0));
    break;
  }
  case "ssh-proxy": {
    const { runSshProxy } = await import("./ssh-proxy.ts");
    runSshProxy(args);
    break;
  }
  case "hook": {
    const { runHook } = await import("./cli.ts");
    await runHook(args);
    break;
  }
  default: {
    const { runCli } = await import("./cli.ts");
    await runCli(command, args);
  }
}

export {};
