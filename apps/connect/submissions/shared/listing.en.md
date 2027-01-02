# Listing text, draft

**Status: DRAFT.** Not submitted anywhere. The publisher name, contact and audience come from the owner's private file, the category and every URL are still open. Label it **Technical preview** until a signed-in client has completed the whole workflow on Windows.

**Name:** Hardware AI Studio

**One line:** Design a device enclosure, simulate its firmware, and inspect the result in 3D.

**Short (30 characters, OpenAI):** CAD and firmware simulation

**Long:**

> Hardware AI Studio lets you talk through a small electronic device while the real work happens on your own computer. Ask for a light-sensing lamp, choose two thresholds, and Studio runs compiled ATmega328P firmware in a simulator, checks every sample, and shows the lamp on a 3D enclosure. Then ask whether the board still fits in a narrower box: the CAD kernel answers with the parts that collide and the space they share, and your assistant can propose a fix for you to accept.
>
> It is made for adult makers, prototyping teams and hardware developers. The separate education prototype is not part of it. Results are nominal simulation. Nothing is measured on a real board, light levels are not lux, and a passing check is not a safety or manufacturing approval. Clearance and freedom checks do not show by themselves that parts are connected well enough to transmit force.
>
> The plugin is only the connection. It needs Hardware AI Studio, a separate Windows app, installed on the same computer.

**Keywords:** cad, electronics, firmware, simulation, prototyping, arduino, enclosure, 3d

**Conditions of use:** 64-bit Windows 11 on x64 (Windows 10 is not tested); Studio installed for the same Windows account, with the assistant plugin option on; an assistant app that runs local MCP servers on that computer.

**Three example requests**

1. "Create a LightDock draft called Desk lamp. Run the light levels 80, 51, 20, 51, 80 with thresholds 40 and 60, and explain why the two 51 readings differ."
2. "On that draft, would the board still fit if the enclosure were 70 mm wide? Only propose the change, do not apply it."
3. "Compare the 40/60 and 45/55 thresholds on the same light levels and show me the samples where the lamp differs."

## Limits a reviewer should know

- Windows x64 only. There is no macOS or Linux installer.
- The Studio window is in Vietnamese. Tool names, descriptions, errors from CAD and this plugin are in English; some error messages from the simulator are in Vietnamese.
- Boards and firmware are a fixed list. Users cannot upload firmware or run code.
- No mains voltage, no thermal, strength or electrical safety analysis, no certification.
- Dimensions of the board, plug, LED and sensor in the LightDock template are illustrative.
- One connection at a time per assistant. A second route shows only a status tool.

## Do not write

User numbers, ratings, certifications, partnerships, "official", "safe", "ready to manufacture", "works offline with your assistant" (the assistant itself is online), or any URL that does not answer yet.
