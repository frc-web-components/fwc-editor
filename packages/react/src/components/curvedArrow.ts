/**
 * Copyright (c) 2017-2018 FIRST
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *     * Redistributions of source code must retain the above copyright
 *       notice, this list of conditions and the following disclaimer.
 *     * Redistributions in binary form must reproduce the above copyright
 *       notice, this list of conditions and the following disclaimer in the
 *       documentation and/or other materials provided with the distribution.
 *     * Neither the name of FIRST nor the
 *       names of its contributors may be used to endorse or promote products
 *       derived from this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY FIRST AND CONTRIBUTORS "AS IS" AND ANY
 * EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY NONINFRINGEMENT AND FITNESS FOR A PARTICULAR
 * PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL FIRST OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
 * ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

/**
 * Curved arrows for the drivebase widgets, as SVG shapes. The arrows follow a
 * circular, rather than elliptical, path. Their heads are always the same isosceles
 * triangle, with a base as long as its height: roughly a 63-63-54 triangle.
 */

type Point = { x: number; y: number };

export type ArrowShape =
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'path'; d: string }
  | { type: 'polygon'; points: string };

const toDegrees = (radians: number) => (radians * 180) / Math.PI;

function triangle(p1: Point, p2: Point, p3: Point): ArrowShape {
  return { type: 'polygon', points: `${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}` };
}

// https://stackoverflow.com/questions/5736398/how-to-calculate-the-svg-path-for-an-arc-of-a-circle
function polarToCartesian(centerX: number, centerY: number, radius: number, angleInDegrees: number): Point {
  const angleInRadians = (angleInDegrees * Math.PI) / 180.0;
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY - radius * Math.sin(angleInRadians),
  };
}

function arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): ArrowShape {
  const start = polarToCartesian(x, y, radius, endAngle);
  const end = polarToCartesian(x, y, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  const sweepFlag = endAngle > startAngle ? 1 : 0;
  return { type: 'path', d: ['M', start.x, start.y, 'A', radius, radius, 0, largeArcFlag, sweepFlag, end.x, end.y].join(' ') };
}

/** The head of a straight arrow. */
function straightHead(startAngle: number, size: number, xOffset: number, bodyLength: number): ArrowShape {
  const base = size / 2;
  // Unit vector to the end of the shaft
  const ux = Math.cos(startAngle);
  const uy = Math.sin(startAngle);
  // Vector to the center of the base of the head
  const bx = Math.cos(startAngle + Math.PI / 2) * base;
  const by = Math.sin(startAngle + Math.PI / 2) * base;

  return triangle(
    { x: ux * bodyLength - bx + xOffset, y: uy * bodyLength - by },
    { x: ux * bodyLength + bx + xOffset, y: uy * bodyLength + by },
    { x: ux * (size + bodyLength) + xOffset, y: uy * (size + bodyLength) },
  );
}

/**
 * A straight arrow, which is a curved arrow with an infinite radius.
 *
 * @param length   the length of the arrow
 * @param angle    the angle of the arrow, in radians
 * @param xOffset  how far to move the arrow along the X axis
 * @param headSize the length of the arrow's head
 */
export function createStraight(length: number, angle: number, xOffset: number, headSize: number): ArrowShape[] {
  const x = Math.cos(angle) * length;
  const y = Math.sin(angle) * length;
  return [{ type: 'line', x1: xOffset, y1: 0, x2: x + xOffset, y2: y }, straightHead(angle, headSize, xOffset, length)];
}

/** The arc of a curved arrow's body. Angles are in radians; `length` is in the units of `radius`. */
function makeBody(startAngle: number, radius: number, length: number, xOffset: number): ArrowShape {
  const angle = toDegrees(length / radius);
  return arc(xOffset, 0, radius, toDegrees(startAngle), toDegrees(startAngle) - angle);
}

/** The head of a curved arrow. */
function curvedHead(startAngle: number, size: number, arcRadius: number, xOffset: number, arcLength: number): ArrowShape {
  const base = size / 2;
  // Angle to the base of the arrow
  const angleToBase = arcLength / arcRadius - startAngle;
  // Radius to the tip of the arrow
  const tipRadius = Math.sqrt(size * size + arcRadius * arcRadius);
  // Angle to the tip. The tip is past the end of the arc in the direction of travel,
  // which the sign of the arc length gives.
  const angleToTip = (arcLength + size * Math.sign(arcLength)) / arcRadius - startAngle;

  const ux = Math.cos(angleToBase);
  const uy = Math.sin(angleToBase);

  return triangle(
    { x: (arcRadius + base) * ux + xOffset, y: (arcRadius + base) * uy },
    { x: tipRadius * Math.cos(angleToTip) + xOffset, y: tipRadius * Math.sin(angleToTip) },
    { x: (arcRadius - base) * ux + xOffset, y: (arcRadius - base) * uy },
  );
}

/**
 * A curved arrow.
 *
 * @param startAngle the starting angle of the arc, in radians
 * @param radius     the radius of the arrow. Must not be negative.
 * @param length     the length of the arrow, in the units of `radius`
 * @param xOffset    how far to move the arc along the X axis
 * @param headSize   the length of the arrow's head
 */
export function create(startAngle: number, radius: number, length: number, xOffset: number, headSize: number): ArrowShape[] {
  if (radius < 0) throw new Error(`Radius cannot be negative. Given: ${radius}`);
  if (headSize < 0) throw new Error(`The size of the arrowhead cannot be negative. Given: ${headSize}`);
  if (radius === Infinity) return createStraight(length, startAngle, xOffset, headSize);
  return [makeBody(startAngle, radius, length, xOffset), curvedHead(startAngle, headSize, radius, xOffset, length)];
}

/** A curved arrow that sweeps `sweepAngle` radians: create(startAngle, radius, radius * sweepAngle, xOffset, headSize). */
export function createPolar(startAngle: number, radius: number, sweepAngle: number, xOffset: number, headSize: number): ArrowShape[] {
  return create(startAngle, radius, radius * sweepAngle, xOffset, headSize);
}
