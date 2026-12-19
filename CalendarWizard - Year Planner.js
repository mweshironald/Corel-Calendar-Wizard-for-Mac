// ============================================================================
//  COREL DRAW CALENDAR WIZARD  -  Template: YEAR PLANNER
//
//  RUN      : CorelDRAW > File > Scripts > Scripts inspector (or Window >
//             Inspectors > Scripts) > JavaScript > User Scripts >
//             double-click this script.
//  RESULT   : A single-page year-at-a-glance document with all 12 months
//             plus a design area (top band in portrait, left panel in
//             landscape).
//  LAYERS   : Calendar                     - the printed calendar grids
//             Design Guide (non-printing)  - frame + caption of the design area
//             Design Artwork               - empty layer for your images and text
//  YEAR     : Double-click the script once to open the "Choose a year" page,
//             click the year you want, then double-click the script again.
//             Or set a fixed year in SETTINGS below to skip the chooser.
//  SETTINGS : CorelDRAW's JavaScript engine has no input dialog (only alert),
//             so the wizard options live in the SETTINGS block below this
//             header. Edit year / startMonday / colours, save the file,
//             then double-click the script to run it.
//  TEMPLATES: CalendarWizard.js                  Classic
//             CalendarWizard - Photo Frame.js    Photo Frame
//             CalendarWizard - Modern Sidebar.js Modern Sidebar
//             CalendarWizard - Year Planner.js   Year at a glance (this file)
// ============================================================================

(function () {

    // ======================= SETTINGS - edit these ==========================
    // CorelDRAW's JavaScript engine has no input dialog (only alert), so the
    // wizard questions are answered here. Change a value, save, then run.

    var SETTINGS = {
        templateName: "Year Planner",
        layout: "year",

        // Calendar year.
        //   0    = open the "Choose a year" page (click a year, run the script again)
        //   2027 = build 2027 directly, without the chooser (any year 1900-2200)
        year: 0,

        // true = weeks start on Monday, false = weeks start on Sunday.
        startMonday: true,

        // Monthly templates only: add a cover page with a large design area.
        includeCover: true,

        // true  = match the page size of the currently open document
        //         (falls back to paperWidth/paperHeight if no document is open)
        // false = always use paperWidth x paperHeight (millimetres)
        useActiveDocumentSize: true,
        paperWidth: 210,
        paperHeight: 297,

        // Fonts
        fontTitle: "Arial",
        fontBody: "Arial",

        // Template colours (hex "#RRGGBB")
        colors: {
            primary: "#1E4D3B",      // deep forest green title band / panel
            accent: "#D99A2B",       // gold accent strip
            headerText: "#FFFFFF",   // text on the primary bands
            weekdayBg: "#E1EFE7",    // pale green weekday strip
            weekdayText: "#1E4D3B",  // weekday labels
            bodyText: "#1F2A26",     // current-month day numbers
            weekendText: "#A8641A",  // weekend day numbers
            grid: "#B9D1C3",         // cell outlines
            cell: "#FFFFFF",         // current-month cell fill
            mutedCell: "#F3F8F4",    // days from other months
            mutedText: "#9DB3A5",    // numbers from other months
            designFrame: "#D99A2B",  // design-area guide frame (on white)
            designTitle: "#9A6A14",  // "DESIGN AREA" caption
            designSub: "#8A7A5A",    // design-area hint text
            panelFrame: "#E8C27A",   // design-area guide frame (on the green panel)
            panelTitle: "#FFFFFF",
            panelSub: "#CFE3D5"
        }
    };

    // ======================= END OF SETTINGS ================================


    var PT_PER_MM = 72 / 25.4;

    // ------------------------------------------------------------------------
    //  Small helpers
    // ------------------------------------------------------------------------

    function HexToRGB(hex) {
        var h = String(hex).replace("#", "");
        h = h.replace(/^\s+|\s+$/g, "");
        return parseInt(h, 16);
    }

    function ParseColors(src) {
        var out = {};
        var k;
        for (k in src) {
            if (Object.prototype.hasOwnProperty.call(src, k)) {
                out[k] = HexToRGB(src[k]);
            }
        }
        return out;
    }

    function BlendColor(c1, c2, t) {
        var r1 = (c1 >> 16) & 255, g1 = (c1 >> 8) & 255, b1 = c1 & 255;
        var r2 = (c2 >> 16) & 255, g2 = (c2 >> 8) & 255, b2 = c2 & 255;
        var r = Math.round(r1 + (r2 - r1) * t);
        var g = Math.round(g1 + (g2 - g1) * t);
        var b = Math.round(b1 + (b2 - b1) * t);
        return (r << 16) | (g << 8) | b;
    }

    function MinD(a, b) { return a < b ? a : b; }

    function ClampD(v, lo, hi) {
        if (v < lo) { return lo; }
        if (v > hi) { return hi; }
        return v;
    }

    function MonthName(mo, shortNames) {
        var full = ["January", "February", "March", "April", "May", "June",
                    "July", "August", "September", "October", "November", "December"];
        var abbr = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        return shortNames ? abbr[mo - 1] : full[mo - 1];
    }

    function DaysInMonth(y, m) {
        if (m === 2) {
            return ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28;
        }
        return (m === 4 || m === 6 || m === 9 || m === 11) ? 30 : 31;
    }

    // 0 = Sunday, 1 = Monday ... 6 = Saturday (Gregorian calendar)
    function DayOfWeek(y, m, d) {
        var t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
        if (m < 3) { y -= 1; }
        return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[m - 1] + d) % 7;
    }

    // Converts a value in any CorelDRAW cdrUnit to millimetres.
    function ConvertToMM(value, unit, dpi) {
        switch (unit) {
            case 0: return value / 10000;                        // cdrTenthMicron
            case 1: return value * 25.4;                         // cdrInch
            case 2: return value * 304.8;                        // cdrFoot
            case 3: return value;                                // cdrMillimeter
            case 4: return value * 10;                           // cdrCentimeter
            case 5: return value * 25.4 / (dpi > 0 ? dpi : 300); // cdrPixel
            case 6: return value * 1609344;                      // cdrMile
            case 7: return value * 1000;                         // cdrMeter
            case 8: return value * 1000000;                      // cdrKilometer
            case 9: return value * 0.376065;                     // cdrDidots
            case 11: return value * 914.4;                       // cdrYard
            case 14: return value * 25.4 / 72;                   // cdrPoint
            case 15: return value * 0.25;                        // cdrUnitQ
            case 16: return value * 0.25;                        // cdrUnitH
            default: return value;
        }
    }

    // ------------------------------------------------------------------------
    //  Drawing primitives
    // ------------------------------------------------------------------------

    // Draws a rectangle from its TOP-LEFT corner (CorelDRAW page coordinates,
    // y up, millimetres). fillHex < 0 means "no fill".
    function AddRect(layer, left, top, width, height, fillHex, outlineHex, outlineWidth) {
        var sh = layer.CreateRectangle(left, top, left + width, top - height);
        if (fillHex === null || fillHex === undefined || fillHex < 0) {
            sh.Fill.ApplyNoFill();
        } else {
            sh.Fill.UniformColor.RGBAssign((fillHex >> 16) & 255, (fillHex >> 8) & 255, fillHex & 255);
        }
        if (outlineWidth && outlineWidth > 0 && outlineHex !== null && outlineHex !== undefined && outlineHex >= 0) {
            sh.Outline.Width = outlineWidth;
            sh.Outline.Color.RGBAssign((outlineHex >> 16) & 255, (outlineHex >> 8) & 255, outlineHex & 255);
        } else {
            sh.Outline.SetNoOutline();
        }
        return sh;
    }

    // Adds artistic text centred on (cx, cy).
    function AddText(layer, cx, cy, txt, fontName, sizePt, colorHex, bold) {
        var sh = layer.CreateArtisticText(0, 0, txt, undefined, undefined, fontName, sizePt);
        if (bold) {
            try { sh.Text.Story.Bold = true; } catch (e) { }
        }
        sh.CenterX = cx;
        sh.CenterY = cy;
        sh.Fill.UniformColor.RGBAssign((colorHex >> 16) & 255, (colorHex >> 8) & 255, colorHex & 255);
        return sh;
    }

    // Every calendar page gets these three layers:
    //   Calendar                      - the calendar grid itself (prints)
    //   Design Guide (non-printing)   - frame + caption that marks the design area
    //   Design Artwork                - empty layer where the user adds artwork
    function SetupPage(pg) {
        var cal = pg.CreateLayer("Calendar");
        var guide = pg.CreateLayer("Design Guide (non-printing)");
        var art = pg.CreateLayer("Design Artwork");
        var nonPrinting = false;
        try {
            guide.Printable = false;
            if (guide.Printable === false) { nonPrinting = true; }
        } catch (e) { }
        return { cal: cal, guide: guide, art: art, guideNonPrinting: nonPrinting };
    }

    // Non-printing placeholder shown over the design area.
    function DrawDesignPlaceholder(layer, x, top, w, h, ctx, titleText, subText, style) {
        if (w <= 2 || h <= 2) { return; }
        var c = ctx.colors;
        var frame = (style && style.frame !== undefined) ? style.frame : c.designFrame;
        var fill = (style && style.fill !== undefined) ? style.fill : null;
        var titleColor = (style && style.title !== undefined) ? style.title : c.designTitle;
        var subColor = (style && style.sub !== undefined) ? style.sub : c.designSub;
        var lineWidth = (style && style.lineWidth !== undefined) ? style.lineWidth : 0.35;

        AddRect(layer, x, top, w, h, fill, frame, lineWidth);

        var base = MinD(w, h);
        var titlePt = ClampD(base * 0.085 * PT_PER_MM, 7, 32);
        var maxTitlePt = (w * 0.9) / (titleText.length * 0.62 * 0.3528);
        if (titlePt > maxTitlePt) { titlePt = maxTitlePt; }
        if (titlePt < 5) { titlePt = 5; }

        var subLines = [];
        var li, longest = 0;
        if (subText) {
            if (typeof subText === "string") { subLines = [subText]; }
            else { subLines = subText; }
            for (li = 0; li < subLines.length; li++) {
                if (subLines[li].length > longest) { longest = subLines[li].length; }
            }
        }

        var subPt = 0;
        if (longest > 0) {
            subPt = titlePt * 0.5;
            if (subPt < 6) { subPt = 6; }
            if (subPt > 12) { subPt = 12; }
            var maxSubPt = (w * 0.92) / (longest * 0.5 * 0.3528 * 1.05);
            if (subPt > maxSubPt) { subPt = maxSubPt; }
            if (subPt < 4.5) { subPt = 0; }
        }

        var titleMm = titlePt / PT_PER_MM;
        var subMm = subPt > 0 ? subPt / PT_PER_MM : 0;
        var lineGap = subMm * 0.45;
        var subBlockH = (subPt > 0 && subLines.length > 0)
            ? subLines.length * subMm + (subLines.length - 1) * lineGap
            : 0;
        var gapMm = subBlockH > 0 ? titleMm * 0.45 : 0;
        var blockH = titleMm + gapMm + subBlockH;
        var midY = top - h / 2;
        var curTop = midY + blockH / 2;

        AddText(layer, x + w / 2, curTop - titleMm / 2, titleText, ctx.fontTitle, titlePt, titleColor, true);
        curTop -= titleMm + gapMm;

        for (li = 0; li < subLines.length && subPt > 0; li++) {
            AddText(layer, x + w / 2, curTop - subMm / 2, subLines[li], ctx.fontBody, subPt, subColor, false);
            curTop -= subMm + lineGap;
        }
    }

    // ------------------------------------------------------------------------
    //  One month grid (full-size month page or small year-planner block)
    // ------------------------------------------------------------------------

    function DrawMonthGrid(layer, x, top, w, h, ctx, month, mini) {
        var c = ctx.colors;
        var headerH = h * (mini ? 0.17 : 0.135);
        var weekdayH = h * (mini ? 0.125 : 0.07);
        var gridH = h - headerH - weekdayH;
        var colW = w / 7;
        var cellH = gridH / 6;
        var i, col, row, cx, ctop, dayNum, shown, fillHex, textHex;
        var titleText = mini ? MonthName(month, true) : MonthName(month, false) + " " + ctx.yr;

        // Month title band
        AddRect(layer, x, top, w, headerH, c.primary, null, 0);
        var titlePt = ClampD(headerH * (mini ? 0.44 : 0.40) * PT_PER_MM, mini ? 5 : 9, mini ? 14 : 40);
        var maxTitlePt = (w * 0.9) / (titleText.length * 0.60 * 0.3528);
        if (titlePt > maxTitlePt) { titlePt = maxTitlePt; }
        AddText(layer, x + w / 2, top - headerH / 2, titleText, ctx.fontTitle, titlePt, c.headerText, true);

        // Weekday strip
        AddRect(layer, x, top - headerH, w, weekdayH, c.weekdayBg, null, 0);
        var labels = ctx.startMonday
            ? ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
            : ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
        var weekdayPt = ClampD(weekdayH * (mini ? 0.36 : 0.44) * PT_PER_MM, mini ? 3.5 : 5, mini ? 8 : 20);
        var maxWeekdayPt = (colW * 0.9) / (3 * 0.62 * 0.3528);
        if (weekdayPt > maxWeekdayPt) { weekdayPt = maxWeekdayPt; }
        for (i = 0; i < 7; i++) {
            AddText(layer, x + (i + 0.5) * colW, top - headerH - weekdayH / 2, labels[i],
                ctx.fontBody, weekdayPt, c.weekdayText, true);
        }

        // Six rows of seven date cells
        var daysCur = DaysInMonth(ctx.yr, month);
        var firstDow = DayOfWeek(ctx.yr, month, 1);
        var offset = ctx.startMonday ? (firstDow + 6) % 7 : firstDow;
        var lineW = mini ? 0.1 : 0.18;
        var dayPt = ClampD(MinD(cellH * (mini ? 0.46 : 0.30), colW * 0.55) * PT_PER_MM,
            mini ? 3.5 : 6, mini ? 10 : 36);
        var gridTop = top - headerH - weekdayH;

        for (i = 0; i < 42; i++) {
            col = i % 7;
            row = Math.floor(i / 7);
            cx = x + col * colW;
            ctop = gridTop - row * cellH;
            dayNum = i - offset + 1;

            if (dayNum >= 1 && dayNum <= daysCur) {
                shown = dayNum;
                fillHex = c.cell;
                textHex = c.bodyText;
                var isWeekend = ctx.startMonday ? (col === 5 || col === 6) : (col === 0 || col === 6);
                if (isWeekend && c.weekendText !== undefined) { textHex = c.weekendText; }
            } else if (dayNum < 1) {
                shown = dayNum + (month === 1 ? 31 : DaysInMonth(ctx.yr, month - 1));
                fillHex = c.mutedCell;
                textHex = c.mutedText;
            } else {
                shown = dayNum - daysCur;
                fillHex = c.mutedCell;
                textHex = c.mutedText;
            }

            AddRect(layer, cx, ctop, colW, cellH, fillHex, c.grid, lineW);
            AddText(layer, cx + colW / 2,
                mini ? (ctop - cellH / 2) : (ctop - cellH * 0.28),
                String(shown), ctx.fontBody, dayPt, textHex, false);
        }
    }

    // ------------------------------------------------------------------------
    //  Generic cover page (monthly templates)
    // ------------------------------------------------------------------------

    function DrawCoverPage(pg, ctx) {
        var W = ctx.w, H = ctx.h, m = ctx.margin, c = ctx.colors;
        var layers = SetupPage(pg);
        ctx.guideNonPrinting = layers.guideNonPrinting;
        var innerW = W - 2 * m;
        var gap = MinD(W, H) * 0.025;
        var bandH = ClampD(H * 0.085, 14, 34);
        var stripH = MinD(1.6, bandH * 0.1);

        AddRect(layers.cal, m, H - m, innerW, bandH, c.primary, null, 0);
        AddRect(layers.cal, m, H - m - bandH, innerW, stripH, c.accent, null, 0);

        var title = "CALENDAR " + ctx.yr;
        var titlePt = ClampD(bandH * 0.42 * PT_PER_MM, 12, 44);
        var maxTitlePt = (innerW * 0.9) / (title.length * 0.60 * 0.3528);
        if (titlePt > maxTitlePt) { titlePt = maxTitlePt; }
        AddText(layers.cal, W / 2, H - m - bandH / 2, title, ctx.fontTitle, titlePt, c.headerText, true);

        var dTop = H - m - bandH - stripH - gap;
        var dH = dTop - m;
        DrawDesignPlaceholder(layers.guide, m, dTop, innerW, dH, ctx,
            "COVER DESIGN AREA",
            ["Create your cover artwork here: photos, logos, titles and text",
             "Place everything on the Design Artwork layer"],
            {
                frame: (c.coverFrame !== undefined ? c.coverFrame : c.designFrame),
                title: (c.coverTitle !== undefined ? c.coverTitle : c.designTitle),
                sub: (c.coverSub !== undefined ? c.coverSub : c.designSub),
                lineWidth: 0.45
            });
    }

    // ------------------------------------------------------------------------
    //  Template layout
    // ------------------------------------------------------------------------

    function DrawYearPage(pg, ctx) {
        var W = ctx.w, H = ctx.h, c = ctx.colors;
        var layers = SetupPage(pg);
        ctx.guideNonPrinting = layers.guideNonPrinting;
        var m = MinD(W, H) * 0.04;
        var innerW = W - 2 * m, innerH = H - 2 * m;
        var gap = MinD(W, H) * 0.02;
        var mo, col, row, mx, mtop;

        if (W < H) {
            // Portrait: title band, design band, then 3 x 4 months
            var titleH = ClampD(innerH * 0.075, 12, 30);
            var stripH = MinD(1.6, titleH * 0.08);

            AddRect(layers.cal, m, H - m, innerW, titleH, c.primary, null, 0);
            AddRect(layers.cal, m, H - m - titleH, innerW, stripH, c.accent, null, 0);

            var title = "CALENDAR " + ctx.yr;
            var titlePt = ClampD(titleH * 0.42 * PT_PER_MM, 12, 44);
            var maxTitlePt = (innerW * 0.9) / (title.length * 0.60 * 0.3528);
            if (titlePt > maxTitlePt) { titlePt = maxTitlePt; }
            AddText(layers.cal, W / 2, H - m - titleH / 2, title, ctx.fontTitle, titlePt, c.headerText, true);

            var designTop = H - m - titleH - stripH - gap;
            var designH = innerH * 0.155;
            DrawDesignPlaceholder(layers.guide, m, designTop, innerW, designH, ctx,
                "DESIGN AREA",
                ["Add a photo, logo or custom artwork here - use the Design Artwork layer"],
                { lineWidth: 0.4 });

            var monthsTop = designTop - designH - gap;
            var monthsH = monthsTop - m;
            var cols = 3, rows = 4;
            var monthW = (innerW - (cols - 1) * gap) / cols;
            var monthH = (monthsH - (rows - 1) * gap) / rows;
            for (mo = 1; mo <= 12; mo++) {
                col = (mo - 1) % cols;
                row = Math.floor((mo - 1) / cols);
                mx = m + col * (monthW + gap);
                mtop = monthsTop - row * (monthH + gap);
                DrawMonthGrid(layers.cal, mx, mtop, monthW, monthH, ctx, mo, true);
            }
        } else {
            // Landscape: design panel on the left, 4 x 3 months on the right
            var panelW = innerW * 0.30;
            var px = m, ptop = H - m;
            var stripH2 = MinD(2.2, panelW * 0.05);

            AddRect(layers.cal, px, ptop, panelW, innerH, c.primary, null, 0);
            AddRect(layers.cal, px, ptop, panelW, stripH2, c.accent, null, 0);

            var smallPt = ClampD(panelW * 0.085 * PT_PER_MM, 8, 16);
            var smallMm = smallPt / PT_PER_MM;
            var smallTop = ptop - 8;
            AddText(layers.cal, px + panelW / 2, smallTop - smallMm / 2, "CALENDAR",
                ctx.fontBody, smallPt, c.headerText, true);

            var yrPt = ClampD(panelW * 0.26 * PT_PER_MM, 20, 64);
            var yrMm = yrPt / PT_PER_MM;
            var yrTop = smallTop - smallMm - 2.5;
            AddText(layers.cal, px + panelW / 2, yrTop - yrMm / 2, String(ctx.yr),
                ctx.fontTitle, yrPt, c.headerText, true);

            var gx = px + 5, gw = panelW - 10;
            var gTop = yrTop - yrMm - 7;
            var gBottom = ptop - innerH + 5;
            DrawDesignPlaceholder(layers.guide, gx, gTop, gw, gTop - gBottom, ctx,
                "DESIGN AREA",
                ["Add a photo, logo or custom artwork", "on the Design Artwork layer"],
                { frame: c.panelFrame, title: c.panelTitle, sub: c.panelSub, lineWidth: 0.45 });

            var cols2 = 4, rows2 = 3;
            var monthsX = px + panelW + gap;
            var monthsW = innerW - panelW - gap;
            var monthW2 = (monthsW - (cols2 - 1) * gap) / cols2;
            var monthH2 = (innerH - (rows2 - 1) * gap) / rows2;
            for (mo = 1; mo <= 12; mo++) {
                col = (mo - 1) % cols2;
                row = Math.floor((mo - 1) / cols2);
                mx = monthsX + col * (monthW2 + gap);
                mtop = ptop - row * (monthH2 + gap);
                DrawMonthGrid(layers.cal, mx, mtop, monthW2, monthH2, ctx, mo, true);
            }
        }
    }

    // ------------------------------------------------------------------------
    //  Document assembly
    // ------------------------------------------------------------------------

    function ResolvePageSize(cfg) {
        if (cfg.useActiveDocumentSize) {
            try {
                if (host.Documents.Count > 0) {
                    var d = host.ActiveDocument;
                    if (d !== null && d !== undefined) {
                        var unit = d.Unit;
                        var dpi = 300;
                        try { dpi = d.Resolution; } catch (e0) { }
                        var aw = ConvertToMM(d.ActivePage.SizeWidth, unit, dpi);
                        var ah = ConvertToMM(d.ActivePage.SizeHeight, unit, dpi);
                        if (aw >= 20 && ah >= 20 && aw < 5000 && ah < 5000) {
                            return { w: aw, h: ah };
                        }
                    }
                }
            } catch (e) { }
        }
        return { w: cfg.paperWidth, h: cfg.paperHeight };
    }

    function BuildSummary(cfg, ctx, total, W, H) {
        var lines = [];
        lines.push("Calendar created - " + cfg.templateName + " template");
        lines.push("Year: " + ctx.yr + "    Weeks start on: " + (cfg.startMonday ? "Monday" : "Sunday"));
        lines.push("Pages: " + total + "    Page size: " + W.toFixed(1) + " x " + H.toFixed(1) + " mm");
        lines.push("");
        lines.push("Every page has these layers:");
        lines.push("- Calendar: the calendar grid");
        lines.push("- Design Guide (non-printing): frame showing the design area");
        lines.push("- Design Artwork: add your photos, images and text here");
        if (!ctx.guideNonPrinting) {
            lines.push("");
            lines.push("Note: hide or delete the 'Design Guide' layer before printing.");
        }
        return lines.join("\n");
    }

    function BuildDocument(yr) {
        var cfg = SETTINGS;
        var colors = ParseColors(cfg.colors);
        var size = ResolvePageSize(cfg);
        var W = size.w, H = size.h;

        var doc = host.CreateDocument();
        doc.Unit = 3; // cdrMillimeter

        var ctx = {
            w: W,
            h: H,
            yr: yr,
            startMonday: cfg.startMonday,
            margin: MinD(W, H) * 0.05,
            colors: colors,
            fontTitle: cfg.fontTitle,
            fontBody: cfg.fontBody,
            guideNonPrinting: true
        };

        var layout = cfg.layout;
        var total = 1;
        if (layout === "monthly") { total = 12 + (cfg.includeCover ? 1 : 0); }
        if (total > 1) { doc.AddPages(total - 1); }

        var index = 1, pg, mo;

        if (layout === "year") {
            pg = doc.Pages.Item(1);
            pg.SetSize(W, H);
            pg.Activate();
            DrawYearPage(pg, ctx);
            pg.Name = "Year " + yr;
        } else {
            if (cfg.includeCover) {
                pg = doc.Pages.Item(index);
                pg.SetSize(W, H);
                pg.Activate();
                DrawCoverPage(pg, ctx);
                pg.Name = "Cover";
                index++;
            }
            for (mo = 1; mo <= 12; mo++) {
                pg = doc.Pages.Item(index);
                pg.SetSize(W, H);
                pg.Activate();
                DrawMonthPage(pg, ctx, mo);
                pg.Name = MonthName(mo, false) + " " + yr;
                index++;
            }
        }

        // Leave page 1 open with its artwork layer active, ready for designing.
        var first = doc.Pages.Item(1);
        first.Activate();
        try {
            var art = first.Layers.Item("Design Artwork");
            if (art !== null && art !== undefined) { art.Activate(); }
        } catch (e1) { }
        try { host.ActiveWindow.ActiveView.ToFitPage(); } catch (e2) { }

        return BuildSummary(cfg, ctx, total, W, H);
    }

    // ------------------------------------------------------------------------
    //  Year chooser
    //
    //  CorelDRAW's JavaScript engine has no input dialog (only alert), so the
    //  year chooser is an in-document page. The script creates (or activates)
    //  a "Choose a year" page with clickable year buttons. Click a year to
    //  select it, then run the script again: it reads the selected button and
    //  builds the calendar for that year.
    // ------------------------------------------------------------------------

    var CHOOSER_LAYER = "Year Chooser";
    var YEAR_PREFIX = "WIZARD_YEAR:";

    function IsChooserDoc(doc) {
        if (doc === null || doc === undefined) { return false; }
        try {
            var lay = doc.Pages.Item(1).Layers.Item(CHOOSER_LAYER);
            if (lay !== null && lay !== undefined) { return true; }
        } catch (e) { }
        return false;
    }

    function FindOpenChooser() {
        try {
            var n = host.Documents.Count;
            for (var i = 1; i <= n; i++) {
                var d = host.Documents.Item(i);
                if (IsChooserDoc(d)) { return d; }
            }
        } catch (e) { }
        return null;
    }

    // Reads the year button that is selected on the chooser page.
    // Returns { status: "year", year: N } | { status: "noSelection" } | { status: "notChooser" }.
    function ResolveChooserSelection() {
        var doc = null;
        try { doc = host.ActiveDocument; } catch (e) { doc = null; }
        if (!IsChooserDoc(doc)) { return { status: "notChooser" }; }

        var sh = null;
        try { sh = doc.ActiveShape; } catch (e2) { sh = null; }
        if (sh === null || sh === undefined) { return { status: "noSelection" }; }

        var nm = "";
        try { nm = String(sh.Name); } catch (e3) { nm = ""; }
        if (nm.indexOf(YEAR_PREFIX) === 0) {
            var y = parseInt(nm.substring(YEAR_PREFIX.length), 10);
            if (!isNaN(y) && y >= 1900 && y <= 2200) { return { status: "year", year: y }; }
        }
        return { status: "noSelection" };
    }

    function FitTextPt(txt, widthMm, pt, factor, minPt) {
        var maxPt = (widthMm * 0.92) / (txt.length * factor * 0.3528);
        if (pt > maxPt) { pt = maxPt; }
        if (pt < minPt) { pt = minPt; }
        return pt;
    }

    function ChooserMessage(createdNow) {
        var lines = [];
        lines.push("Calendar Wizard - choose a year");
        lines.push("");
        if (createdNow) {
            lines.push("A new 'Choose a year' page has been created.");
        } else {
            lines.push("The 'Choose a year' page was already open - it is now in front.");
        }
        lines.push("");
        lines.push("1. Click the year you want on that page to select it.");
        lines.push("2. Double-click this Calendar Wizard script again.");
        lines.push("");
        lines.push("The calendar is then built for the selected year.");
        lines.push("");
        lines.push("Tip: to skip the chooser, set year: 2027 (for example) in the");
        lines.push("SETTINGS block at the top of this script.");
        return lines.join("\n");
    }

    // Creates the year chooser page, or activates it if it is already open.
    // Returns true when a new chooser document was created.
    function ShowYearChooser() {
        var existing = FindOpenChooser();
        if (existing !== null) {
            try { existing.Activate(); } catch (e0) { }
            return false;
        }

        var cfg = SETTINGS;
        var c = ParseColors(cfg.colors);
        var size = ResolvePageSize(cfg);
        var W = size.w, H = size.h;

        var thisYear = (new Date()).getFullYear();
        var firstYear = thisYear - 5;
        var count = 20;
        var cols = 4;
        var rows = Math.ceil(count / cols);

        var doc = host.CreateDocument();
        doc.Unit = 3; // cdrMillimeter
        var pg = doc.Pages.Item(1);
        pg.SetSize(W, H);
        pg.Activate();
        pg.Name = "Choose a year";

        var layer = pg.CreateLayer(CHOOSER_LAYER);
        var m = MinD(W, H) * 0.05;
        var innerW = W - 2 * m;
        var gap = MinD(W, H) * 0.025;
        var titleH = ClampD(H * 0.10, 16, 40);
        var stripH = MinD(1.6, titleH * 0.08);

        // Heading band (its name also marks this document as the year chooser)
        var band = AddRect(layer, m, H - m, innerW, titleH, c.primary, null, 0);
        try { band.Name = "WIZARD_CHOOSER"; } catch (e1) { }
        AddRect(layer, m, H - m - titleH, innerW, stripH, c.accent, null, 0);

        var title = "CALENDAR WIZARD - CHOOSE A YEAR";
        var titlePt = ClampD(titleH * 0.42 * PT_PER_MM, 14, 44);
        titlePt = FitTextPt(title, innerW, titlePt, 0.6, 12);
        AddText(layer, W / 2, H - m - titleH / 2, title, cfg.fontTitle, titlePt, c.headerText, true);

        // Instructions
        var s1 = "1.  Click the year you want below to select it.";
        var s2 = "2.  Double-click this Calendar Wizard script again to build the calendar for that year.";
        var bodyPt = ClampD(MinD(W, H) * 0.021 * PT_PER_MM, 9, 16);
        bodyPt = FitTextPt(s2, innerW, bodyPt, 0.5, 8);
        var lineH = (bodyPt / PT_PER_MM) * 1.8;
        var ty = H - m - titleH - stripH - gap * 0.9;
        AddText(layer, W / 2, ty - lineH / 2, s1, cfg.fontBody, bodyPt, c.bodyText, false);
        ty -= lineH;
        AddText(layer, W / 2, ty - lineH / 2, s2, cfg.fontBody, bodyPt, c.bodyText, false);
        ty -= lineH;

        // Year buttons (click one to select it; the script reads the selection)
        var gridTop = ty - gap * 0.5;
        var gridH = gridTop - m;
        var cellW = (innerW - (cols - 1) * gap) / cols;
        var cellH = (gridH - (rows - 1) * gap) / rows;
        var cellFill = BlendColor(c.primary, 0xFFFFFF, 0.88);
        var yearPt = ClampD(MinD(cellH * 0.42, cellW * 0.40) * PT_PER_MM, 10, 44);

        for (var i = 0; i < count; i++) {
            var y = firstYear + i;
            var col = i % cols;
            var row = Math.floor(i / cols);
            var bx = m + col * (cellW + gap);
            var btop = gridTop - row * (cellH + gap);

            var btn = AddRect(layer, bx, btop, cellW, cellH, cellFill, c.primary, 0.45);
            try { btn.Name = YEAR_PREFIX + y; } catch (e2) { }
            var lbl = AddText(layer, bx + cellW / 2, btop - cellH / 2, String(y), cfg.fontTitle, yearPt, c.primary, true);
            try { lbl.Name = YEAR_PREFIX + y; } catch (e3) { }
        }

        try { host.ActiveWindow.ActiveView.ToFitPage(); } catch (e4) { }
        return true;
    }

    // ------------------------------------------------------------------------
    //  Run
    // ------------------------------------------------------------------------

    var optimized = false;
    try {
        var cfg = SETTINGS;
        var yr = 0;

        if (cfg.year > 0) {
            // Fixed year set in SETTINGS - skip the chooser.
            yr = cfg.year;
        } else {
            var sel = ResolveChooserSelection();
            if (sel.status === "notChooser") {
                var createdNow = ShowYearChooser();
                alert(ChooserMessage(createdNow));
                return;
            }
            if (sel.status === "noSelection") {
                alert("Calendar Wizard - choose a year\n\nClick one of the year buttons on the 'Choose a year' page to select it, then double-click this Calendar Wizard script again.");
                return;
            }
            yr = sel.year;
        }

        try { host.Optimization = true; optimized = true; } catch (e0) { }
        try { host.EventsEnabled = false; } catch (e0) { }
        var summary = BuildDocument(yr);
        if (optimized) { try { host.Optimization = false; } catch (e0) { } }
        try { host.EventsEnabled = true; } catch (e0) { }
        alert(summary);
    } catch (e) {
        if (optimized) { try { host.Optimization = false; } catch (e0) { } }
        try { host.EventsEnabled = true; } catch (e0) { }
        alert("Calendar Wizard error:\n" + ((e && e.message) ? e.message : String(e)));
    }

})();
