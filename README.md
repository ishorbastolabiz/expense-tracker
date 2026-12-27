# Expense Tracker

Record what you spend and see where the money goes, in Canadian dollars.

**Live:** https://ishorbastolabiz.github.io/expense-tracker/

## Who it's for

Anyone who wants a simple spending record without creating an account.

## Features

- Add and delete expenses with a description, amount, category and date
- Totals for this month and overall
- Filter by category and month
- Chart of spending by category

## How it's built

Plain HTML, CSS and JavaScript, with [Chart.js](https://www.chartjs.org) for the chart and no build
step. Amounts are stored in whole cents to avoid rounding errors. Hosted on GitHub Pages.

## Run it

There is nothing to install. Download the repository and open `index.html` in a browser. The chart needs an internet
connection, because Chart.js loads from a CDN.

## Data and privacy

- Expenses are saved only in your browser (`localStorage`). They are never uploaded.
- They are not encrypted, so anyone using the same browser profile can see them.
- There is no backup or sync. Clearing your browser data deletes them.
