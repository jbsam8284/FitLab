# JB Fit

Fit a curve to your readings and find out what it really tells you. JB Fit does weighted least-squares fitting with the Levenberg–Marquardt method, gives every parameter with its uncertainty, checks the fit with residuals, χ² and a runs test, compares models with AIC and BIC, and turns the fitted curve into the answers you need, each with its own uncertainty and a sentence in plain words. It runs entirely in the browser: no server, no database, no sign-in. Fits are saved on the device (browser storage) and can be saved to and opened from a file.

## What it does

- Data: type or paste readings, or open a CSV file. Each line is x and y, then if you have them the uncertainty of y and of x. A constant u(y) or u(x) can be set for all points. A line starting with # is kept but left out of the fit, and any point can be switched off with one tap.
- Models: straight line (with or without intercept), quadratic, cubic, quadratic through zero, exponential growth or decay, exponential approach to a level, power law, logarithmic, saturation curve, logistic curve, Gaussian (with or without baseline), Lorentzian, sine wave, damped oscillation, or your own formula with + − * / ^, brackets and the usual functions. Every name in your formula other than x becomes a parameter.
- Fitting: weighted least squares by Levenberg–Marquardt with QR factorisation and scaled steps; starting values found automatically (grid search for the built-in models, seeded multistart when a fit is hard). Uncertainties in x are handled by the effective-variance method.
- Weighting: by the given uncertainties (absolute), relative weights scaled by the scatter, or no weights. JB Fit says which it used and why.
- Parameters with standard uncertainty, interval at 68.27%, 90%, 95% or 99% (t-distribution where the scatter sets the scale), relative uncertainty, covariance and correlation matrix, with strongly correlated pairs marked.
- Goodness of fit: χ², reduced χ² with its p-value, R² and adjusted R², residual standard deviation, the Wald–Wolfowitz runs test on the residual signs, residual plot and table with large residuals flagged.
- Answers from the curve, each with uncertainty by error propagation through the full covariance: the value at a given x, the x for a given y, the highest or lowest point, the area under the curve, or any formula in the parameters.
- Model comparison: AIC, AICc, BIC, Akaike weights and a plain verdict, with all the curves overlaid. One tap switches to another model.
- Straightening helpers: ln, log10, 1/x, x², √x on either axis, with uncertainties carried through.
- Confidence and prediction bands at the chosen level.
- Publication graphs: journal one-column and two-column sizes, slide and square presets or your own size, font and font size, colour or black and white, markers, error bars, bands, legend and a results box. Downloads as SVG, or PNG at 150, 300 or 600 dpi, plus the curve as CSV.
- Everyday templates with realistic Indian values: best cruising speed for mileage (and the petrol cost of driving fast), car stopping distance (reaction time and braking), concrete cube strength gain (IS 10262 target for M25), fertiliser dose for the best paddy yield (including the urea that pays for itself), solar panel output through the day (units made and their value at the tariff), when the water tank will be empty, and a blank fit.
- Every result also comes in plain words, on screen and in the report.
- Answers can be saved as a file that opens in JB Measure, so a fitted result can go into an uncertainty budget.
- Report as a single web page to download, or print and save as PDF. Readings, fitted values and residuals as a CSV file for spreadsheets.
- Installs as an app on phones and computers and works offline. Light and dark themes.

The fitting engine was checked against all the nonlinear datasets of the NIST Statistical Reference Datasets (except Nelson, which needs a log-transformed response). From the second NIST starting values every problem reaches the certified parameters to six or more significant digits; from the first, harder, starting values the few that stall reach them with multistart.

## Files

- `index.html` the page
- `js/expr.js` reads formulas and works out their derivatives
- `js/stats.js` t, χ² and F distributions, rounding of results
- `js/fit.js` all fitting maths: Levenberg–Marquardt, uncertainties, bands, answers, model comparison (no page code; can be tested on its own with Node)
- `js/models.js` the built-in models with their starting values
- `js/plot.js` the graphs (plain SVG, no chart library) and PNG export
- `js/templates.js` the ready-made templates
- `js/app.js` screens, saving, reports
- `css/app.css`, `css/report.css` styles
- `sw.js` offline support; `manifest.webmanifest` and `icons/` for installing


## References

- NIST Statistical Reference Datasets, Nonlinear Regression (itl.nist.gov/div898/strd)
- K. Levenberg (1944), A method for the solution of certain non-linear problems in least squares, Quarterly of Applied Mathematics 2, 164–168
- D. W. Marquardt (1963), An algorithm for least-squares estimation of nonlinear parameters, SIAM Journal 11, 431–441
- W. H. Press et al., Numerical Recipes, 3rd edition (2007), chapter 15
- J. Orear (1982), Least squares when both variables have uncertainties, American Journal of Physics 50, 912–916
- K. P. Burnham and D. R. Anderson, Model Selection and Multimodel Inference, 2nd edition (2002)
- A. Wald and J. Wolfowitz (1940), On a test whether two samples are from the same population, Annals of Mathematical Statistics 11, 147–162
- JCGM 100:2008 (GUM), for the expression of uncertainty
- IS 10262:2019, concrete mix proportioning; IS 516, testing compressive strength
