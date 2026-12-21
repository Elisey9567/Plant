import { cronJobs, makeFunctionReference } from "convex/server";
const crons = cronJobs();
crons.interval(
  "publish due videos",
  { minutes: 30 },
  makeFunctionReference<"action">("publisher:tick"),
  {},
);
export default crons;
