function formatTelegramPlainText(answer) {
  return String(answer)
    .replace(/\$([^$\n]+)\$/g, "$1")
    .replace(/\\(?:d?frac)\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2")
    .replace(/\\sqrt\{([^{}]+)\}/g, "sqrt($1)")
    .replace(/\\Delta/g, "Delta")
    .replace(/\\times/g, "x")
    .replace(/\\approx/g, "approximately")
    .replace(/\\pm/g, "+/-")
    .replace(/\\(?:left|right)/g, "")
    .replace(/\\(?:leq|le)\b/g, "<=")
    .replace(/\\(?:geq|ge)/g, ">=")
    .replace(/\\(?:text|mathrm|operatorname)\{([^{}]+)\}/g, "$1")
    .replace(/\\/g, "")
    .replace(/\*\*/g, "")
    .replace(/\u00bd/g, "1/2")
    .replace(/\u2153/g, "1/3")
    .replace(/\u2154/g, "2/3")
    .replace(/\u00bc/g, "1/4")
    .replace(/\u00be/g, "3/4")
    .replace(/\u00b0/g, " degrees")
    .replace(/\u00b1/g, "+/-")
    .replace(/\u00d7/g, "x")
    .replace(/\u0394/g, "Delta")
    .replace(/\u2248/g, "approximately")
    .replace(/\u2264/g, "<=")
    .replace(/\u2265/g, ">=")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}


module.exports = formatTelegramPlainText;
