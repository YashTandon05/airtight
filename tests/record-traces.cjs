// Loaded only by the practice server. Collect Next's OpenTelemetry spans alongside
// stdout and stderr in the test process. Nothing goes to disk or a tracing service.
const { inspect } = require("node:util");
const { trace, INVALID_SPAN_CONTEXT } = require("next/dist/compiled/@opentelemetry/api");

function record(...values) {
  console.log(inspect(values, { depth: Infinity, showHidden: true, maxStringLength: null, maxArrayLength: null }));
}

function startSpan(name, options) {
  record(name, options);
  const span = trace.wrapSpanContext(INVALID_SPAN_CONTEXT);
  span.isRecording = () => true;
  for (const method of ["setAttribute", "setAttributes", "setStatus", "updateName", "addEvent", "recordException", "addLink", "addLinks"]) {
    span[method] = (...values) => {
      record(...values);
      return span;
    };
  }
  return span;
}

const tracer = {
  startSpan,
  startActiveSpan(name, ...args) {
    const run = args.pop();
    return run(startSpan(name, args[0]));
  },
};
trace.setGlobalTracerProvider({ getTracer: () => tracer });
