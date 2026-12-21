import assert from "node:assert";

import jsdom_global from "jsdom-global";

import Group from "../lib/timeline/component/Group.js";

const internals = {};

const DAY = 24 * 60 * 60 * 1000;
const margin = { axis: 20, item: { horizontal: 10, vertical: 10 } };

// A range item laid out at 10px per day, so that its position does not depend on the window.
const rangeItem = (id, startDay, endDay) => ({
  id,
  data: { id, subgroup: "a", start: startDay * DAY, end: endDay * DAY },
  left: startDay * 10,
  width: (endDay - startDay) * 10,
  height: 30,
  top: null,
  stack: true,
  displayed: false,
  options: { rtl: false },
  setParent() {},
  isVisible(range) {
    return this.data.start < range.end && this.data.end > range.start;
  },
  show() {
    this.displayed = true;
  },
  hide() {
    this.displayed = false;
  },
  redraw() {
    this.displayed = true;
    return [];
  },
  repositionX() {},
});

const createGroup = (options, withSubgroups = true) => {
  const range = { start: 0, end: 20 * DAY };
  const itemSet = {
    options: {
      groupEditable: {},
      stack: true,
      stackSubgroups: true,
      ...options,
    },
    body: { emitter: { on() {}, off() {} }, range, xss: (html) => html },
    groupTouchParams: { isDragging: false },
  };
  const group = new Group(
    1,
    withSubgroups ? { id: 1, subgroupStack: { a: true } } : { id: 1 },
    itemSet,
  );

  // Two overlapping items in the first window, two more that overlap each other further on.
  const items = [
    rangeItem(1, 1, 10),
    rangeItem(2, 5, 15),
    rangeItem(3, 31, 40),
    rangeItem(4, 35, 45),
  ];
  items.forEach((item) => {
    if (!withSubgroups) delete item.data.subgroup;
    group.add(item);
  });
  group.order();
  group.isVisible = true;

  return { group, items, range };
};

const redrawAfterZoomOut = (options) => {
  const { group, items, range } = createGroup(options);
  group._redrawItems(true, true, margin, range);

  range.end = 50 * DAY;
  group._redrawItems(true, true, margin, range);

  return items.map((item) => item.top);
};

describe("Timeline Group", () => {
  before(() => {
    internals.jsdom_global = jsdom_global();
  });

  after(() => {
    internals.jsdom_global();
  });

  describe("disabled stacking with a custom order", () => {
    for (const withSubgroups of [false, true]) {
      for (const stackSubgroups of [false, true]) {
        it(`keeps overlapping items at the same height (subgroups: ${withSubgroups}, stackSubgroups: ${stackSubgroups})`, () => {
          const { group, items, range } = createGroup(
            {
              stack: false,
              stackSubgroups,
              order: (a, b) => a.id - b.id,
            },
            withSubgroups,
          );
          group._redrawItems(true, true, margin, range);

          assert.notStrictEqual(items[0].top, null);
          assert.strictEqual(items[0].top, items[1].top);

          range.end = 50 * DAY;
          group._redrawItems(true, true, margin, range);

          assert.notStrictEqual(items[2].top, null);
          assert.strictEqual(items[2].top, items[3].top);
        });
      }
    }

    it("removes existing stacking when stack is disabled", () => {
      const { group, items, range } = createGroup({
        order: (a, b) => a.id - b.id,
      });
      group._redrawItems(true, true, margin, range);
      assert.notStrictEqual(items[0].top, items[1].top);

      group.itemSet.options.stack = false;
      group._redrawItems(true, true, margin, range);

      assert.strictEqual(items[0].top, items[1].top);
    });
  });

  describe("subgroup stacking", () => {
    it("stacks items that come into view when zooming out", () => {
      const [, , top3, top4] = redrawAfterZoomOut({});

      assert.notStrictEqual(top3, top4);
    });

    it("stacks items that come into view when zooming out with a custom order", () => {
      const [, , top3, top4] = redrawAfterZoomOut({
        order: (a, b) => a.id - b.id,
      });

      assert.notStrictEqual(top3, null);
      assert.notStrictEqual(top3, top4);
    });

    it("places items the same way with and without a custom order", () => {
      assert.deepStrictEqual(
        redrawAfterZoomOut({ order: (a, b) => a.id - b.id }),
        redrawAfterZoomOut({}),
      );
    });
  });
});
