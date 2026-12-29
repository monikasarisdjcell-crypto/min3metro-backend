import "@fastify/jwt";
import { JwtUserPayload } from "./domain";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: JwtUserPayload;
    user: JwtUserPayload;
  }
}

