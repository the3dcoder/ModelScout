const { parameters } = require("../app/studio/designs.cjs");
function collection(refined, companion = "stand", figurine = false) {
  function piece(kind, title, reason, critique) {
    const values = parameters(kind);
    if (refined) values.relief = 1.4;
    return { title, color: "#368374", values, reason, critique };
  }
  function pair(name, description, radii, use, promo, tool) {
    return {
      name,
      description,
      ...(promo === "figurine" && tool === "tray" ? {} : { radii }),
      ...(refined
        ? {
            critique:
              "The original fine face could disappear in a thick first layer. Raise relief from 1.2 to 1.4 mm.",
          }
        : {}),
      sculpt:
        "A freestanding sculpture inspired by " +
        name +
        ", stepped podium, no text.",
      promo: piece(
        promo,
        name + " keepsake",
        description,
        "Check the smallest raised stroke in the slicer.",
      ),
      companion: piece(
        tool,
        name + " workstation",
        use,
        "Measure the loaded object and check clearance and balance.",
      ),
    };
  }
  return {
    summary: refined
      ? "Revised workshop set with taller relief."
      : "Three accessories for coaches.",
    contour: pair(
      "Tempo arc",
      "Trace an uneven loop around the interval mark.",
      [48, 42, 34, 39, 31, 44, 49, 45],
      "Park the workout plan markers next to the timer.",
      figurine ? "figurine" : "crest",
      figurine && companion !== "tray" ? "tray" : "caddy",
    ),
    project: pair(
      "Coach shield",
      "Hang a shield above the demo station.",
      [31, 35, 47, 45, 49, 45, 47, 35],
      "Repeat the same framing across recorded sessions.",
      "crest",
      companion,
    ),
    radial: pair(
      "Split star",
      "Alternate five high and low training intervals.",
      [48, 32, 48, 32, 48, 32, 48, 32, 48, 32],
      "Separate session pencils from whiteboard markers.",
      figurine ? "token" : "crest",
      "caddy",
    ),
  };
}
module.exports = { collection };
